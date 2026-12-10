<?php

namespace App\Services;

use App\Models\Conformidad;
use App\Models\Entregable;
use App\Models\EntregableMensaje;
use App\Models\Proyecto;
use App\Models\Resultado;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Conformidades de la contraparte (modulo opcional "contraparte", F2).
 *
 *  - El administrador o un jefe del proyecto la solicita sobre un entregable completado o un
 *    resultado marcados con "requiere conformidad", o sobre el cierre del proyecto.
 *  - Cualquier contraparte con acceso de la entidad la otorga u observa (al observar, con comentario).
 *  - Cierre: si la entidad tiene contraparte, al aprobar la ultima fase se pide sola y el proyecto
 *    culmina recien cuando se otorga. Sin contraparte (o con el modulo apagado) culmina como siempre.
 *  - La conformidad es informativa: no bloquea la aprobacion de las fases.
 */
class Conformidades
{
    public static function activo(): bool
    {
        return ModulosOpcionales::activo('contraparte');
    }

    /** Contrapartes con acceso vigente a la entidad del proyecto. */
    public static function contrapartes(Proyecto $proyecto): Collection
    {
        return User::where('estado', 'activo')
            ->whereHas('perfilContraparte', fn ($q) => $q->where('entidad_id', $proyecto->entidad_id))
            ->whereHas('roles', fn ($r) => $r->where('slug', 'contraparte')->where('activo', true))
            ->pluck('id');
    }

    /** El cierre espera la conformidad de la contraparte. */
    public static function exigeCierre(Proyecto $proyecto): bool
    {
        return self::activo() && self::contrapartes($proyecto)->isNotEmpty();
    }

    /** Todas las fases aprobadas y el proyecto aun en ejecucion (esperando el cierre). */
    public static function esperaCierre(Proyecto $proyecto): bool
    {
        return $proyecto->estado === 'en_ejecucion'
            && $proyecto->fases()->exists()
            && ! $proyecto->fases()->where('estado', '!=', 'aprobada')->exists();
    }

    /** Puede solicitar: el administrador con "editar" en Proyectos o un jefe del proyecto. */
    public static function puedeSolicitar(Proyecto $proyecto, User $usuario): bool
    {
        return (AccesoProyectos::veTodos($usuario) && $usuario->puede('proyectos', 'editar'))
            || FlujoEntregables::rolEnProyecto($proyecto, $usuario) === 'jefe';
    }

    public static function puedeResponder(Proyecto $proyecto, User $usuario): bool
    {
        return AccesoProyectos::entidadContraparte($usuario) === $proyecto->entidad_id;
    }

    /**
     * @param  'entregable'|'resultado'|'cierre'  $tipo
     */
    public static function solicitar(Proyecto $proyecto, string $tipo, Model $item, ?User $usuario, ?string $mensaje = null): Conformidad
    {
        if (! self::activo()) {
            abort(422, 'El módulo "'.etiqueta('modulo.contraparte').'" está desactivado.');
        }
        if (self::contrapartes($proyecto)->isEmpty()) {
            abort(422, 'La entidad del proyecto no tiene ninguna '.mb_strtolower(etiqueta('rol.contraparte')).' con acceso. Dé acceso a un contacto desde Entidades y contactos.');
        }
        self::validarItem($proyecto, $tipo, $item);
        if (self::pendiente($item)) {
            abort(422, 'Ya hay un pedido de conformidad pendiente para esto.');
        }

        $conformidad = DB::transaction(function () use ($proyecto, $item, $usuario, $mensaje) {
            $conformidad = Conformidad::create([
                'proyecto_id' => $proyecto->id,
                'conformable_type' => $item::class,
                'conformable_id' => $item->getKey(),
                'estado' => 'pendiente',
                'mensaje' => $mensaje ? mb_substr(trim($mensaje), 0, 1000) : null,
                'solicitada_por' => $usuario?->id,
                'solicitada_at' => now(),
            ]);
            self::marcarItem($item, 'pendiente');
            Actividad::registrar('proyectos', 'conformidad', 'Solicitó la conformidad '.self::delItem($conformidad), $proyecto);

            return $conformidad;
        });

        Notificador::enviar(self::contrapartes($proyecto), 'conformidad_solicitada',
            'Se pide su conformidad: '.self::descripcion($conformidad), $mensaje ?: $proyecto->titulo,
            '/proyectos/'.$proyecto->id.'?pestana=conformidades', $proyecto);

        return $conformidad;
    }

    /** Pedido de cierre automatico al aprobar la ultima fase (se llama dentro de la transaccion). */
    public static function solicitarCierre(Proyecto $proyecto, User $usuario): Conformidad
    {
        return self::solicitar($proyecto, 'cierre', $proyecto, $usuario, 'Se aprobaron todas las fases del proyecto.');
    }

    public static function responder(Conformidad $conformidad, User $usuario, string $estado, ?string $comentario): bool
    {
        if ($conformidad->estado !== 'pendiente') {
            abort(422, 'Esta conformidad ya fue respondida.');
        }
        $proyecto = $conformidad->proyecto;
        $item = $conformidad->conformable;
        $culmina = false;

        DB::transaction(function () use ($conformidad, $usuario, $estado, $comentario, $proyecto, $item, &$culmina) {
            $conformidad->update([
                'estado' => $estado,
                'comentario' => $comentario ? trim($comentario) : null,
                'respondida_por' => $usuario->id,
                'respondida_at' => now(),
            ]);
            if ($item) {
                self::marcarItem($item, $estado);
            }
            Actividad::registrar('proyectos', 'conformidad', ($estado === 'otorgada' ? 'Otorgó' : 'Observó').' la conformidad '.self::delItem($conformidad), $proyecto);

            // Cierre otorgado: el proyecto culmina.
            if ($conformidad->tipo() === 'cierre' && $estado === 'otorgada' && self::esperaCierre($proyecto)) {
                self::culminar($proyecto, 'al otorgarse la conformidad de cierre');
                $culmina = true;
            }
        });

        $destino = collect([$conformidad->solicitada_por])->merge(Notificador::equipo($proyecto, 'jefe'))->filter()->unique();
        Notificador::enviar($destino, 'conformidad_respondida',
            ($estado === 'otorgada' ? 'Conformidad otorgada: ' : 'Conformidad observada: ').self::descripcion($conformidad),
            $comentario ?: ($culmina ? 'El proyecto culminó.' : null), '/proyectos/'.$proyecto->id.'?pestana=conformidades', $proyecto);
        if ($culmina) {
            Notificador::enviar(Notificador::equipo($proyecto), 'proyecto_estado', 'El proyecto '.$proyecto->codigo.' culminó',
                'La '.mb_strtolower(etiqueta('rol.contraparte')).' otorgó la conformidad de cierre.', '/proyectos/'.$proyecto->id, $proyecto);
        }

        return $culmina;
    }

    /** Culmina un proyecto con todas sus fases aprobadas (cierre otorgado o cierre sin contraparte). */
    public static function culminar(Proyecto $proyecto, string $motivo): void
    {
        $proyecto->forceFill(['estado' => 'culminado'])->saveQuietly();
        Actividad::registrar('proyectos', 'estado', 'El proyecto '.$proyecto->codigo.' culminó '.$motivo.'.',
            $proyecto, ['estado' => 'en_ejecucion'], ['estado' => 'culminado']);
        AvanceProyecto::recalcular($proyecto);
    }

    /** Al reabrir una fase, el pedido de cierre pendiente deja de tener sentido. */
    public static function retirarCierrePendiente(Proyecto $proyecto): void
    {
        Conformidad::where('conformable_type', Proyecto::class)->where('conformable_id', $proyecto->id)
            ->where('estado', 'pendiente')->get()->each->delete();
    }

    public static function pendiente(Model $item): ?Conformidad
    {
        return Conformidad::where('conformable_type', $item::class)->where('conformable_id', $item->getKey())
            ->where('estado', 'pendiente')->first();
    }

    /** Resumen para la ficha del proyecto. */
    public static function resumenProyecto(Proyecto $proyecto): array
    {
        $porEstado = Conformidad::where('proyecto_id', $proyecto->id)->selectRaw('estado, COUNT(*) AS total')->groupBy('estado')->pluck('total', 'estado');
        $cierre = Conformidad::where('conformable_type', Proyecto::class)->where('conformable_id', $proyecto->id)->latest('id')->first();

        return [
            'pendientes' => (int) ($porEstado['pendiente'] ?? 0),
            'otorgadas' => (int) ($porEstado['otorgada'] ?? 0),
            'observadas' => (int) ($porEstado['observada'] ?? 0),
            'espera_cierre' => self::esperaCierre($proyecto),
            'cierre' => $cierre?->estado,
            'tiene_contraparte' => self::contrapartes($proyecto)->isNotEmpty(),
        ];
    }

    /**
     * Lo que se muestra en la pestana Conformidades: entregables y resultados marcados y el cierre,
     * cada uno con su historial. La contraparte ve de cada entregable solo los archivos entregados.
     */
    public static function listaProyecto(Proyecto $proyecto, User $usuario): array
    {
        $historial = Conformidad::where('proyecto_id', $proyecto->id)->with(['solicitante:id,nombres,apellidos', 'respondedor:id,nombres,apellidos'])
            ->orderByDesc('id')->get()->groupBy(fn ($c) => $c->conformable_type.'#'.$c->conformable_id);
        $deItem = fn (Model $m) => ($historial[$m::class.'#'.$m->getKey()] ?? collect())->map(fn ($c) => $c->resumen())->values();
        $consultores = $proyecto->integrantes()->withTrashed()->where('tipo', 'consultor')->pluck('user_id');

        $entregables = Entregable::where('proyecto_id', $proyecto->id)->where('tipo', 'entregable')->where('requiere_conformidad', true)
            ->with(['fase:id,orden,nombre', 'tipoEntregable:id,nombre', 'mensajes.adjuntos'])->orderBy('proyecto_fase_id')->orderBy('ciclo')->orderBy('id')->get()
            ->map(function (Entregable $e) use ($deItem, $consultores) {
                // Archivos entregados por los consultores: la ultima version de cada uno.
                $archivos = $e->mensajes->whereIn('user_id', $consultores)->flatMap(fn (EntregableMensaje $m) => $m->adjuntos)
                    ->groupBy(fn ($a) => mb_strtolower($a->nombre_original))->map(fn ($g) => $g->sortByDesc('version')->first()->resumen())->values();

                return [
                    'tipo' => 'entregable',
                    'id' => $e->id,
                    'titulo' => $e->titulo,
                    'detalle' => trim(($e->fase ? 'Fase '.$e->fase->orden.'. '.$e->fase->nombre : '').($e->ciclo > 1 ? ' (ciclo '.$e->ciclo.')' : '')),
                    'tipo_entregable' => $e->tipoEntregable?->nombre,
                    'estado_item' => $e->estado,
                    'estado_item_nombre' => Entregable::ESTADOS[$e->estado] ?? $e->estado,
                    'listo' => $e->estado === 'completado',
                    'conformidad_estado' => $e->conformidad_estado,
                    'archivos' => $archivos,
                    'historial' => $deItem($e),
                ];
            })->values();

        $resultados = Resultado::where('proyecto_id', $proyecto->id)->where('requiere_conformidad', true)->with(['tipo:id,nombre', 'evidencias'])
            ->orderByDesc('fecha')->get()
            ->map(fn (Resultado $r) => [
                'tipo' => 'resultado',
                'id' => $r->id,
                'titulo' => $r->titulo,
                'detalle' => trim(($r->tipo?->nombre ?? '').' · '.$r->fecha?->format('d/m/Y'), ' ·'),
                'descripcion' => $r->descripcion,
                'enlace' => $r->enlace,
                'listo' => true,
                'conformidad_estado' => $r->conformidad_estado,
                'archivos' => $r->evidencias->map(fn ($a) => $a->resumen())->values(),
                'historial' => $deItem($r),
            ])->values();

        $solicita = self::puedeSolicitar($proyecto, $usuario) && $proyecto->estado === 'en_ejecucion';
        $esperaCierre = self::esperaCierre($proyecto);
        $exigeCierre = self::exigeCierre($proyecto);

        return [
            'activo' => self::activo(),
            'tiene_contraparte' => self::contrapartes($proyecto)->isNotEmpty(),
            'entregables' => $entregables,
            'resultados' => $resultados,
            'cierre' => [
                'espera' => $esperaCierre,
                'estado' => Conformidad::where('conformable_type', Proyecto::class)->where('conformable_id', $proyecto->id)->latest('id')->value('estado'),
                'historial' => $deItem($proyecto),
            ],
            'permisos' => [
                'solicitar' => $solicita,
                'responder' => self::puedeResponder($proyecto, $usuario),
                // Sin contraparte (o con el modulo apagado) el administrador culmina a mano.
                'culminar' => $esperaCierre && ! $exigeCierre && AccesoProyectos::veTodos($usuario) && $usuario->puede('proyectos', 'editar'),
            ],
        ];
    }

    public static function descripcion(Conformidad $c): string
    {
        $item = $c->conformable;

        return match ($c->tipo()) {
            'cierre' => 'el cierre del proyecto '.($item?->codigo ?? ''),
            'resultado' => 'el resultado "'.($item?->titulo ?? '').'"',
            default => 'el entregable "'.($item?->titulo ?? '').'"',
        };
    }

    /** "del entregable ...", "del cierre ...": para frases como "la conformidad del ...". */
    public static function delItem(Conformidad $c): string
    {
        return 'del '.substr(self::descripcion($c), 3);
    }

    private static function validarItem(Proyecto $proyecto, string $tipo, Model $item): void
    {
        match ($tipo) {
            'entregable' => (function () use ($proyecto, $item) {
                if ($item->proyecto_id !== $proyecto->id || $item->tipo !== 'entregable' || ! $item->requiere_conformidad) {
                    abort(422, 'Este entregable no está marcado para conformidad de la '.mb_strtolower(etiqueta('rol.contraparte')).'.');
                }
                if ($item->estado !== 'completado') {
                    abort(422, 'Solo se pide conformidad de un entregable completado.');
                }
            })(),
            'resultado' => (function () use ($proyecto, $item) {
                if ($item->proyecto_id !== $proyecto->id || ! $item->requiere_conformidad) {
                    abort(422, 'Este resultado no está marcado para conformidad de la '.mb_strtolower(etiqueta('rol.contraparte')).'.');
                }
            })(),
            'cierre' => (function () use ($proyecto) {
                if (! self::esperaCierre($proyecto)) {
                    abort(422, 'El cierre se pide cuando todas las fases están aprobadas y el proyecto sigue en ejecución.');
                }
            })(),
        };
    }

    private static function marcarItem(Model $item, string $estado): void
    {
        if ($item instanceof Entregable || $item instanceof Resultado) {
            $item->forceFill(['conformidad_estado' => $estado])->saveQuietly();
        }
    }
}
