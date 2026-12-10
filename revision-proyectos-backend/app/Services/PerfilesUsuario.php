<?php

namespace App\Services;

use App\Models\Archivo;
use App\Models\Catalogo;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Perfil de jefe, de consultor y de contraparte: reglas, guardado y formato.
 * Lo usan la pantalla de Usuarios (administrador) y Mi perfil (cada persona).
 */
class PerfilesUsuario
{
    /** Reglas de validacion de los dos perfiles (todos los campos son opcionales). */
    public static function reglas(): array
    {
        $item = fn (string $codigo) => Rule::exists('catalogo_items', 'id')
            ->where('catalogo_id', Catalogo::where('codigo', $codigo)->value('id'))
            ->whereNull('deleted_at');

        return [
            'perfil_jefe' => ['nullable', 'array'],
            'perfil_jefe.area_id' => ['nullable', 'integer', $item('areas')],
            'perfil_jefe.temas' => ['nullable', 'array', 'max:20'],
            'perfil_jefe.temas.*' => ['integer', $item('temas')],
            'perfil_consultor' => ['nullable', 'array'],
            'perfil_consultor.tipo_centro_id' => ['nullable', 'integer', $item('tipos_centro_estudios')],
            'perfil_consultor.centro_estudios' => ['nullable', 'string', 'max:200'],
            'perfil_consultor.especialidad' => ['nullable', 'string', 'max:150'],
            'perfil_consultor.area_id' => ['nullable', 'integer', $item('areas')],
            // CTI Vitae y ORCID: solo se guardan con el modulo opcional encendido.
            'perfil_jefe.cti_vitae_url' => ['nullable', 'url', 'max:255'],
            'perfil_jefe.orcid' => ['nullable', 'string', self::reglaOrcid()],
            'perfil_consultor.cti_vitae_url' => ['nullable', 'url', 'max:255'],
            'perfil_consultor.orcid' => ['nullable', 'string', self::reglaOrcid()],
            'perfil_contraparte' => ['nullable', 'array'],
            'perfil_contraparte.entidad_id' => ['nullable', 'integer', Rule::exists('entidades', 'id')->whereNull('deleted_at')],
            'perfil_contraparte.cargo' => ['nullable', 'string', 'max:120'],
        ];
    }

    public static function mensajes(): array
    {
        return [
            'perfil_jefe.area_id.exists' => 'El área seleccionada no existe o fue eliminada.',
            'perfil_jefe.temas.*.exists' => 'Uno de los temas seleccionados no existe o fue eliminado.',
            'perfil_jefe.temas.max' => 'Puede seleccionar hasta 20 temas.',
            'perfil_consultor.tipo_centro_id.exists' => 'El tipo de centro de estudios no existe o fue eliminado.',
            'perfil_consultor.area_id.exists' => 'El área seleccionada no existe o fue eliminada.',
            'perfil_jefe.cti_vitae_url.url' => 'El enlace de CTI Vitae debe ser una dirección web completa (https://...).',
            'perfil_consultor.cti_vitae_url.url' => 'El enlace de CTI Vitae debe ser una dirección web completa (https://...).',
            'perfil_contraparte.entidad_id.exists' => 'La '.mb_strtolower(etiqueta('termino.entidad')).' seleccionada no existe o fue eliminada.',
        ];
    }

    public static function atributos(): array
    {
        return [
            'perfil_jefe.area_id' => mb_strtolower(etiqueta('campo.area')),
            'perfil_jefe.temas' => mb_strtolower(etiqueta('campo.temas')),
            'perfil_consultor.tipo_centro_id' => mb_strtolower(etiqueta('campo.tipo_centro')),
            'perfil_consultor.centro_estudios' => mb_strtolower(etiqueta('campo.centro_estudios')),
            'perfil_consultor.especialidad' => mb_strtolower(etiqueta('campo.especialidad')),
            'perfil_consultor.area_id' => mb_strtolower(etiqueta('campo.area')),
            'perfil_contraparte.entidad_id' => mb_strtolower(etiqueta('termino.entidad')),
            'perfil_contraparte.cargo' => 'cargo',
        ];
    }

    /**
     * Guarda los perfiles que correspondan a los roles del usuario.
     * Solo se guarda el perfil de un rol que la persona tiene.
     */
    public static function guardar(User $usuario, array $datos): void
    {
        $usuario->load('roles');

        if ($usuario->tieneRolSlug('jefe') && array_key_exists('perfil_jefe', $datos) && is_array($datos['perfil_jefe'])) {
            $perfil = $datos['perfil_jefe'];
            $usuario->perfilJefe()->updateOrCreate([], ['area_id' => $perfil['area_id'] ?? null, ...self::datosInvestigador($perfil)]);

            if (array_key_exists('temas', $perfil)) {
                $antes = $usuario->temas()->pluck('nombre')->sort()->values()->all();
                RelacionLogica::sincronizar($usuario->temas(), $perfil['temas'] ?? []);
                $despues = $usuario->temas()->pluck('nombre')->sort()->values()->all();
                if ($antes !== $despues) {
                    Actividad::registrar('usuarios', 'editar', 'Cambió los temas que domina '.$usuario->nombre_completo, $usuario,
                        ['temas' => $antes], ['temas' => $despues]);
                }
            }
        }

        if ($usuario->tieneRolSlug('consultor') && array_key_exists('perfil_consultor', $datos) && is_array($datos['perfil_consultor'])) {
            $perfil = $datos['perfil_consultor'];
            $usuario->perfilConsultor()->updateOrCreate([], [
                'tipo_centro_id' => $perfil['tipo_centro_id'] ?? null,
                'centro_estudios' => isset($perfil['centro_estudios']) ? trim($perfil['centro_estudios']) ?: null : null,
                'especialidad' => isset($perfil['especialidad']) ? trim($perfil['especialidad']) ?: null : null,
                'area_id' => $perfil['area_id'] ?? null,
                ...self::datosInvestigador($perfil),
            ]);
        }

        if ($usuario->tieneRolSlug('contraparte') && array_key_exists('perfil_contraparte', $datos) && is_array($datos['perfil_contraparte'])
            && ! empty($datos['perfil_contraparte']['entidad_id'])) {
            $perfil = $datos['perfil_contraparte'];
            $usuario->perfilContraparte()->updateOrCreate([], [
                'entidad_id' => $perfil['entidad_id'],
                'cargo' => isset($perfil['cargo']) ? trim($perfil['cargo']) ?: null : null,
            ]);
        }
    }

    /** Una contraparte sin entidad no veria ningun proyecto: se exige al darle el rol. */
    public static function exigirEntidadContraparte(User $usuario, array $datos, array $roles): void
    {
        $esContraparte = Rol::whereIn('id', $roles)->where('slug', 'contraparte')->exists();
        if ($esContraparte && empty($datos['perfil_contraparte']['entidad_id']) && ! $usuario->perfilContraparte()->exists()) {
            throw ValidationException::withMessages([
                'perfil_contraparte.entidad_id' => 'Elija la '.mb_strtolower(etiqueta('termino.entidad')).' que representa la '.mb_strtolower(etiqueta('rol.contraparte')).'.',
            ]);
        }
    }

    /** Datos de los perfiles para el frontend. conCv = consulta tambien el CV vigente. */
    public static function formato(User $usuario, bool $conCv = true): array
    {
        $usuario->loadMissing(['perfilJefe.area', 'temas', 'perfilConsultor.tipoCentro', 'perfilConsultor.area', 'perfilContraparte.entidad', 'perfilContraparte.contacto']);
        $jefe = $usuario->perfilJefe;
        $consultor = $usuario->perfilConsultor;
        $contraparte = $usuario->perfilContraparte;
        $cv = $conCv ? Archivos::vigente($usuario, 'cv') : null;

        return [
            'perfil_jefe' => [
                'area_id' => $jefe?->area_id,
                'area' => $jefe?->area?->nombre,
                'temas' => $usuario->temas->map(fn ($t) => ['id' => $t->id, 'nombre' => $t->nombre])->values(),
                'cti_vitae_url' => $jefe?->cti_vitae_url,
                'orcid' => $jefe?->orcid,
            ],
            'perfil_consultor' => [
                'tipo_centro_id' => $consultor?->tipo_centro_id,
                'tipo_centro' => $consultor?->tipoCentro?->nombre,
                'centro_estudios' => $consultor?->centro_estudios,
                'especialidad' => $consultor?->especialidad,
                'area_id' => $consultor?->area_id,
                'area' => $consultor?->area?->nombre,
                'cti_vitae_url' => $consultor?->cti_vitae_url,
                'orcid' => $consultor?->orcid,
            ],
            'perfil_contraparte' => [
                'entidad_id' => $contraparte?->entidad_id,
                'entidad' => $contraparte?->entidad?->razon_social,
                'cargo' => $contraparte?->cargo,
                'contacto' => $contraparte?->contacto?->nombres,
            ],
            'cv' => $cv?->resumen(),
            // En listados (sin CV) no se consulta la foto, para no hacer una consulta por fila.
            'foto_id' => $conCv ? (self::fotos([$usuario->id])[$usuario->id] ?? null) : null,
            'ctivitae_activo' => ModulosOpcionales::activo('ctivitae'),
        ];
    }

    /**
     * CTI Vitae y ORCID del formulario. Con el modulo apagado no se tocan (se conservan).
     */
    private static function datosInvestigador(array $perfil): array
    {
        if (! ModulosOpcionales::activo('ctivitae')) {
            return [];
        }
        $orcid = isset($perfil['orcid']) ? strtoupper(trim($perfil['orcid'])) : '';

        return [
            'cti_vitae_url' => isset($perfil['cti_vitae_url']) ? trim($perfil['cti_vitae_url']) ?: null : null,
            'orcid' => $orcid !== '' ? $orcid : null,
        ];
    }

    /** ORCID con formato 0000-0000-0000-000X y digito verificador valido (ISO 7064 11,2). */
    public static function reglaOrcid(): \Closure
    {
        return function (string $atributo, mixed $valor, \Closure $falla) {
            $valor = strtoupper(trim((string) $valor));
            if ($valor === '') {
                return;
            }
            if (! preg_match('/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/', $valor)) {
                $falla('El ORCID debe tener el formato 0000-0000-0000-000X.');

                return;
            }
            $digitos = str_replace('-', '', $valor);
            $total = 0;
            for ($i = 0; $i < 15; $i++) {
                $total = ($total + (int) $digitos[$i]) * 2;
            }
            $resultado = (12 - $total % 11) % 11;
            $control = $resultado === 10 ? 'X' : (string) $resultado;
            if ($digitos[15] !== $control) {
                $falla('El ORCID no es válido: revise los dígitos (el último es de control).');
            }
        };
    }

    /** Foto de perfil vigente de cada usuario: [user_id => archivo_id] con una sola consulta. */
    public static function fotos(iterable $ids): array
    {
        $ids = collect($ids)->filter()->unique()->values();
        if ($ids->isEmpty()) {
            return [];
        }

        // La foto de un superadministrador solo la ve otro superadministrador (o el mismo).
        $actual = auth()->user();
        if (! $actual?->es_superadmin) {
            $ids = $ids->diff(User::whereIn('id', $ids)->where('es_superadmin', true)->where('id', '!=', $actual?->id)->pluck('id'))->values();
        }

        return Archivo::where('archivable_type', User::class)->whereIn('archivable_id', $ids)->where('categoria', 'foto_perfil')
            ->orderBy('version')->get(['id', 'archivable_id'])
            ->mapWithKeys(fn ($a) => [$a->archivable_id => $a->id])->all();
    }

    /** Reglas para subir la foto: JPG, PNG o WEBP de hasta 1 MB. */
    public static function reglasFoto(): array
    {
        return [
            'reglas' => ['foto' => ['bail', 'required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:1024']],
            'mensajes' => [
                'foto.required' => 'Seleccione la foto.',
                'foto.uploaded' => 'El servidor rechazó la foto: supera el tamaño máximo que acepta ('.Archivos::limiteServidor().').',
                'foto.mimes' => 'La foto debe ser JPG, PNG o WEBP.',
                'foto.max' => 'La foto no debe pesar más de 1 MB.',
            ],
        ];
    }

    /** Reglas para subir un CV: PDF o Word, maximo 5 MB. */
    public static function reglasCv(): array
    {
        return [
            'reglas' => ['cv' => ['bail', 'required', 'file', 'mimes:pdf,doc,docx', 'max:5120']],
            'mensajes' => [
                'cv.required' => 'Seleccione el archivo del currículum. Si lo eligió, puede que supere el tamaño que acepta el servidor.',
                'cv.uploaded' => 'El servidor rechazó el archivo: supera el tamaño máximo que acepta ('.Archivos::limiteServidor().').',
                'cv.mimes' => 'El currículum debe ser PDF o Word (DOC, DOCX).',
                'cv.max' => 'El currículum no debe pesar más de 5 MB.',
            ],
        ];
    }

    /** Nombre de descarga: "CV - Nombre Apellidos". */
    public static function nombreCv(User $usuario): string
    {
        return 'CV - '.$usuario->nombre_completo;
    }
}
