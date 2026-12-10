<?php

namespace App\Services;

use App\Models\Acta;
use App\Models\Archivo;
use App\Models\CatalogoItem;
use App\Models\CronogramaActividad;
use App\Models\Entidad;
use App\Models\EntidadContacto;
use App\Models\Entregable;
use App\Models\EntregableMensaje;
use App\Models\FaseCiclo;
use App\Models\Indicador;
use App\Models\IndicadorMedicion;
use App\Models\Proyecto;
use App\Models\ProyectoDocumento;
use App\Models\Resultado;
use App\Models\Rol;
use App\Models\Rubrica;
use App\Models\TipoProyecto;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Borrado fisico definitivo desde la Papelera (solo superadministrador).
 *
 * Se trabaja directo sobre las tablas: los modelos prohiben forceDelete a proposito.
 * Todo ocurre en una transaccion y los archivos del disco se borran solo despues de
 * confirmarla, asi un error no deja registros apuntando a archivos que ya no existen.
 *
 * Un registro que otros siguen usando (un usuario que participo en proyectos, una
 * entidad con proyectos, un elemento de catalogo en uso...) no se borra: se avisa
 * que lo bloquea. El historial de actividad (registro_actividades) se conserva.
 */
class BorradoFisico
{
    /** Orden para vaciar la Papelera: primero lo que contiene a otros registros. */
    public const ORDEN_VACIAR = [
        'proyectos', 'documentos', 'entregables', 'actividades', 'actas', 'resultados', 'indicadores', 'mediciones',
        'archivos', 'usuarios', 'contactos', 'entidades', 'rubricas', 'tipos_proyecto', 'catalogo_items', 'roles',
    ];

    /** Rutas de archivos y carpetas a borrar del disco cuando la transaccion se confirme. */
    private array $rutas = [];

    private array $carpetas = [];

    /**
     * Elimina el registro y lo que le pertenece. Lanza ValidationException si otros registros lo usan.
     */
    public static function eliminar(Model $registro, ?User $ejecutor = null): void
    {
        $descripcion = method_exists($registro, 'descripcionActividad') ? $registro->descripcionActividad() : (string) $registro->getKey();
        $borrado = new self();

        DB::transaction(function () use ($borrado, $registro) {
            match (true) {
                $registro instanceof Proyecto => $borrado->proyecto($registro->id),
                $registro instanceof ProyectoDocumento => $borrado->documento($registro->id),
                $registro instanceof Entregable => $borrado->entregables([$registro->id]),
                $registro instanceof CronogramaActividad => $borrado->actividades([$registro->id]),
                $registro instanceof Acta => $borrado->actas([$registro->id]),
                $registro instanceof Resultado => $borrado->resultados([$registro->id]),
                $registro instanceof Indicador => $borrado->indicadores([$registro->id]),
                $registro instanceof IndicadorMedicion => $borrado->mediciones([$registro->id]),
                $registro instanceof Archivo => $borrado->archivos([$registro->id]),
                $registro instanceof User => $borrado->usuario($registro->id),
                $registro instanceof EntidadContacto => $borrado->contacto($registro->id),
                $registro instanceof Entidad => $borrado->entidad($registro->id),
                $registro instanceof Rubrica => $borrado->rubrica($registro->id),
                $registro instanceof TipoProyecto => $borrado->tipoProyecto($registro->id),
                $registro instanceof CatalogoItem => $borrado->catalogoItem($registro->id),
                $registro instanceof Rol => $borrado->rol($registro->id),
                default => throw ValidationException::withMessages(['registro' => 'Este tipo de registro no admite borrado físico.']),
            };
        });

        // La base ya se confirmo: recien ahora se borran los archivos.
        $borrado->borrarDelDisco();

        Actividad::registrar('papelera', 'borrado_fisico', 'Eliminó definitivamente de forma física: "'.$descripcion.'"',
            null, null, null, $ejecutor?->id);
    }

    // ------------------------------------------------------------------ proyectos y su contenido

    private function proyecto(int $id): void
    {
        DB::table('conformidades')->where('proyecto_id', $id)->delete();
        $this->documentos(DB::table('proyecto_documentos')->where('proyecto_id', $id)->pluck('id'));
        $this->entregables(DB::table('entregables')->where('proyecto_id', $id)->pluck('id'));
        $this->resultados(DB::table('resultados')->where('proyecto_id', $id)->pluck('id'));

        $fases = DB::table('proyecto_fases')->where('proyecto_id', $id)->pluck('id');
        $informes = DB::table('informes_hito')->whereIn('proyecto_fase_id', $fases)->pluck('id');
        DB::table('informe_hito_indicadores')->whereIn('informe_hito_id', $informes)->delete();
        DB::table('informes_hito')->whereIn('id', $informes)->delete();

        $this->indicadores(DB::table('indicadores')->where('proyecto_id', $id)->pluck('id'));
        $this->actas(DB::table('actas')->where('proyecto_id', $id)->pluck('id'));
        $this->actividades(DB::table('cronograma_actividades')->where('proyecto_id', $id)->pluck('id'));
        DB::table('constancias')->where('proyecto_id', $id)->delete();
        DB::table('cambios_equipo')->where('proyecto_id', $id)->delete();

        $ciclos = DB::table('fase_ciclos')->whereIn('proyecto_fase_id', $fases)->pluck('id');
        $this->calificaciones(FaseCiclo::class, $ciclos);
        DB::table('fase_ciclos')->whereIn('id', $ciclos)->delete();
        DB::table('proyecto_fases')->whereIn('id', $fases)->delete();

        $integrantes = DB::table('proyecto_integrantes')->where('proyecto_id', $id)->pluck('id');
        DB::table('declaraciones_conflicto')->whereIn('proyecto_integrante_id', $integrantes)->delete();
        DB::table('proyecto_integrantes')->whereIn('id', $integrantes)->delete();

        // Cronograma adjunto y cualquier otro archivo propio del proyecto.
        $this->archivosDe(Proyecto::class, [$id]);
        DB::table('proyectos')->where('id', $id)->delete();
        $this->carpetas[] = "proyectos/{$id}";
    }

    private function documento(int $id): void
    {
        $this->documentos([$id]);
    }

    private function documentos(iterable $ids): void
    {
        $ids = collect($ids);
        if ($ids->isEmpty()) {
            return;
        }
        $this->archivosDe(ProyectoDocumento::class, $ids);
        DB::table('proyecto_documentos')->whereIn('id', $ids)->get(['id', 'proyecto_id'])
            ->each(fn ($d) => $this->carpetas[] = "proyectos/{$d->proyecto_id}/documentos/{$d->id}");
        DB::table('proyecto_documentos')->whereIn('id', $ids)->delete();
    }

    private function entregables(iterable $ids): void
    {
        $ids = collect($ids);
        if ($ids->isEmpty()) {
            return;
        }
        $this->calificaciones(Entregable::class, $ids);
        DB::table('conformidades')->where('conformable_type', Entregable::class)->whereIn('conformable_id', $ids)->delete();

        $mensajes = DB::table('entregable_mensajes')->whereIn('entregable_id', $ids)->pluck('id');
        $this->archivosDe(EntregableMensaje::class, $mensajes);
        // Las respuestas apuntan a su mensaje padre: se sueltan antes de borrar.
        DB::table('entregable_mensajes')->whereIn('id', $mensajes)->update(['parent_id' => null]);
        DB::table('entregable_estados')->whereIn('entregable_id', $ids)->delete();
        DB::table('entregable_mensajes')->whereIn('id', $mensajes)->delete();
        DB::table('entregable_asignados')->whereIn('entregable_id', $ids)->delete();
        $this->archivosDe(Entregable::class, $ids);
        DB::table('entregables')->whereIn('id', $ids)->delete();
    }

    private function calificaciones(string $tipo, iterable $ids): void
    {
        $calificaciones = DB::table('calificaciones')->where('calificable_type', $tipo)->whereIn('calificable_id', collect($ids))->pluck('id');
        DB::table('calificacion_detalles')->whereIn('calificacion_id', $calificaciones)->delete();
        DB::table('calificaciones')->whereIn('id', $calificaciones)->delete();
    }

    private function actividades(iterable $ids): void
    {
        $ids = collect($ids);
        DB::table('acta_acuerdos')->whereIn('actividad_id', $ids)->update(['actividad_id' => null]);
        DB::table('cronograma_reprogramaciones')->whereIn('actividad_id', $ids)->delete();
        DB::table('cronograma_actividades')->whereIn('id', $ids)->delete();
    }

    private function actas(iterable $ids): void
    {
        $ids = collect($ids);
        DB::table('acta_acuerdos')->whereIn('acta_id', $ids)->delete();
        DB::table('acta_participantes')->whereIn('acta_id', $ids)->delete();
        $this->archivosDe(Acta::class, $ids);
        DB::table('actas')->whereIn('id', $ids)->delete();
    }

    private function resultados(iterable $ids): void
    {
        $ids = collect($ids);
        DB::table('conformidades')->where('conformable_type', Resultado::class)->whereIn('conformable_id', $ids)->delete();
        $this->archivosDe(Resultado::class, $ids);
        DB::table('resultados')->whereIn('id', $ids)->delete();
    }

    private function indicadores(iterable $ids): void
    {
        $ids = collect($ids);
        $this->mediciones(DB::table('indicador_mediciones')->whereIn('indicador_id', $ids)->pluck('id'));
        DB::table('informe_hito_indicadores')->whereIn('indicador_id', $ids)->delete();
        DB::table('indicadores')->whereIn('id', $ids)->delete();
    }

    private function mediciones(iterable $ids): void
    {
        $ids = collect($ids);
        $this->archivosDe(IndicadorMedicion::class, $ids);
        DB::table('indicador_mediciones')->whereIn('id', $ids)->delete();
    }

    // ------------------------------------------------------------------ archivos

    private function archivosDe(string $tipo, iterable $ids): void
    {
        $ids = collect($ids);
        if ($ids->isNotEmpty()) {
            $this->archivos(DB::table('archivos')->where('archivable_type', $tipo)->whereIn('archivable_id', $ids)->pluck('id'));
        }
    }

    private function archivos(iterable $ids): void
    {
        $ids = collect($ids);
        if ($ids->isEmpty()) {
            return;
        }
        DB::table('archivos')->whereIn('id', $ids)->pluck('ruta')->filter()->each(fn ($r) => $this->rutas[] = $r);
        DB::table('archivo_descargas')->whereIn('archivo_id', $ids)->delete();
        DB::table('archivos')->whereIn('id', $ids)->delete();
    }

    // ------------------------------------------------------------------ registros que otros usan

    private function usuario(int $id): void
    {
        $this->exigirSinUso('el usuario', [
            ['proyecto_integrantes', 'user_id', 'participación(es) en proyectos'],
            ['entregable_asignados', 'user_id', 'entregable(s) asignado(s)'],
            ['entregable_mensajes', 'user_id', 'mensaje(s) en hilos de revisión'],
            ['acta_participantes', 'user_id', 'participación(es) en actas'],
            ['cambios_equipo', 'user_id', 'cambio(s) de equipo'],
            ['cambios_equipo', 'reemplaza_user_id', 'cambio(s) de equipo'],
            ['constancias', 'user_id', 'constancia(s)'],
            ['cronograma_reprogramaciones', 'solicitado_por', 'reprogramación(es) solicitada(s)'],
            ['conformidades', 'respondida_por', 'conformidad(es) respondida(s)'],
        ], $id);

        $this->archivosDe(User::class, [$id]);
        foreach (['rol_user', 'jefe_tema', 'perfiles_jefe', 'perfiles_consultor', 'perfiles_contraparte', 'notificaciones', 'notificacion_preferencias', 'password_historial'] as $tabla) {
            DB::table($tabla)->where('user_id', $id)->delete();
        }
        DB::table('personal_access_tokens')->where('tokenable_type', User::class)->where('tokenable_id', $id)->delete();
        DB::table('users')->where('id', $id)->delete();
        $this->carpetas[] = "usuarios/{$id}";
    }

    private function contacto(int $id): void
    {
        $this->exigirSinUso('el contacto', [
            ['proyectos', 'contacto_principal_id', 'proyecto(s) donde es contacto principal'],
            ['acta_participantes', 'entidad_contacto_id', 'participación(es) en actas'],
        ], $id);
        DB::table('entidad_contactos')->where('id', $id)->delete();
    }

    private function entidad(int $id): void
    {
        $this->exigirSinUso('la entidad', [
            ['proyectos', 'entidad_id', 'proyecto(s)'],
            ['perfiles_contraparte', 'entidad_id', 'cuenta(s) de contraparte'],
        ], $id);
        foreach (DB::table('entidad_contactos')->where('entidad_id', $id)->pluck('id') as $contacto) {
            $this->contacto($contacto);
        }
        DB::table('entidades')->where('id', $id)->delete();
    }

    private function rubrica(int $id): void
    {
        $this->exigirSinUso('la rúbrica', [
            ['proyectos', 'rubrica_id', 'proyecto(s)'],
            ['entregables', 'rubrica_id', 'entregable(s)'],
            ['calificaciones', 'rubrica_id', 'calificación(es)'],
        ], $id);
        DB::table('rubrica_criterios')->where('rubrica_id', $id)->delete();
        DB::table('rubrica_niveles')->where('rubrica_id', $id)->delete();
        DB::table('rubricas')->where('id', $id)->delete();
    }

    private function tipoProyecto(int $id): void
    {
        $this->exigirSinUso('el tipo de proyecto', [['proyectos', 'tipo_proyecto_id', 'proyecto(s)']], $id);
        $fases = DB::table('fases')->where('tipo_proyecto_id', $id)->pluck('id');
        DB::table('fase_entregables_base')->whereIn('fase_id', $fases)->delete();
        DB::table('fases')->whereIn('id', $fases)->delete();
        DB::table('tipos_proyecto')->where('id', $id)->delete();
    }

    private function catalogoItem(int $id): void
    {
        $this->exigirSinUso('el elemento', [
            ['entidades', 'sector_id', 'entidad(es)'],
            ['entidades', 'tipo_entidad_id', 'entidad(es)'],
            ['entregables', 'tipo_entregable_id', 'entregable(s)'],
            ['fase_entregables_base', 'tipo_entregable_id', 'entregable(s) de plantilla'],
            ['jefe_tema', 'tema_id', 'jefe(s) con ese tema'],
            ['perfiles_consultor', 'area_id', 'perfil(es) de consultor'],
            ['perfiles_consultor', 'tipo_centro_id', 'perfil(es) de consultor'],
            ['perfiles_jefe', 'area_id', 'perfil(es) de jefe'],
            ['proyectos', 'area_id', 'proyecto(s)'],
            ['proyectos', 'categoria_id', 'proyecto(s)'],
            ['proyecto_documentos', 'tipo_documento_id', 'documento(s)'],
            ['resultados', 'tipo_resultado_id', 'resultado(s)'],
        ], $id);
        DB::table('catalogo_items')->where('id', $id)->delete();
    }

    private function rol(int $id): void
    {
        // Las asignaciones quitadas (deleted_at) no bloquean; las vigentes si.
        $vigentes = DB::table('rol_user')->where('rol_id', $id)->whereNull('deleted_at')->count();
        if ($vigentes > 0) {
            throw ValidationException::withMessages(['registro' => "No se puede eliminar físicamente el rol: {$vigentes} usuario(s) lo tienen asignado."]);
        }
        DB::table('rol_user')->where('rol_id', $id)->delete();
        DB::table('rol_modulo')->where('rol_id', $id)->delete();
        DB::table('roles')->where('id', $id)->delete();
    }

    /**
     * @param  array<int, array{0: string, 1: string, 2: string}>  $usos  [tabla, columna, descripcion]
     */
    private function exigirSinUso(string $que, array $usos, int $id): void
    {
        $motivos = collect($usos)
            ->map(fn ($u) => [DB::table($u[0])->where($u[1], $id)->count(), $u[2]])
            ->filter(fn ($u) => $u[0] > 0)
            ->map(fn ($u) => $u[0].' '.$u[1])
            ->unique()->values();

        if ($motivos->isNotEmpty()) {
            throw ValidationException::withMessages(['registro' => 'No se puede eliminar físicamente '.$que.' porque otros registros lo usan: '
                .$motivos->implode(', ').'. Puede dejarlo en la Papelera o eliminar primero esos registros.']);
        }
    }

    private function borrarDelDisco(): void
    {
        $disco = Storage::disk('local');
        foreach (array_unique($this->rutas) as $ruta) {
            try {
                $disco->delete($ruta);
            } catch (Throwable) {
                // Si un archivo no se puede borrar queda huerfano en disco, pero la base ya es coherente.
            }
        }
        foreach (array_unique($this->carpetas) as $carpeta) {
            try {
                if ($disco->exists($carpeta)) {
                    $disco->deleteDirectory($carpeta);
                }
            } catch (Throwable) {
            }
        }
    }

    /** Ids aun en la Papelera de un tipo (los que ya cayeron junto con su padre no se repiten). */
    public static function pendientes(string $modelo): Collection
    {
        return $modelo::onlyTrashed()->pluck('id');
    }
}
