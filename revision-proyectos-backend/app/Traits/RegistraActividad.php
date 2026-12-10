<?php

namespace App\Traits;

use App\Services\Actividad;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use LogicException;

/**
 * Registra en el historial de actividad quien creo, edito, elimino o restauro
 * un registro, y llena created_by / updated_by / deleted_by si la tabla los tiene.
 *
 * El modelo puede definir:
 *  - protected string $moduloActividad = 'usuarios';
 *  - public function descripcionActividad(): string
 */
trait RegistraActividad
{
    /** Campos que nunca se guardan en el historial. */
    protected static array $camposNoAuditables = [
        'password', 'remember_token', 'created_at', 'updated_at', 'deleted_at',
        'created_by', 'updated_by', 'deleted_by', 'dos_factor_secreto', 'dos_factor_codigos',
    ];

    protected static array $columnasPorTabla = [];

    public static function bootRegistraActividad(): void
    {
        static::creating(function ($modelo) {
            $usuarioId = auth()->id();
            if ($usuarioId && $modelo->tieneColumnaAuditoria('created_by') && ! $modelo->created_by) {
                $modelo->created_by = $usuarioId;
            }
            if ($usuarioId && $modelo->tieneColumnaAuditoria('updated_by')) {
                $modelo->updated_by = $usuarioId;
            }
        });

        static::updating(function ($modelo) {
            $usuarioId = auth()->id();
            if ($usuarioId && $modelo->tieneColumnaAuditoria('updated_by')) {
                $modelo->updated_by = $usuarioId;
            }
        });

        static::created(function ($modelo) {
            Actividad::registrar(
                $modelo->moduloDeActividad(),
                'crear',
                'Creó '.$modelo->descripcionCompletaActividad(),
                $modelo,
                null,
                $modelo->filtrarAuditables($modelo->getAttributes())
            );
        });

        static::updated(function ($modelo) {
            $cambios = $modelo->filtrarAuditables($modelo->getChanges());
            // La restauracion se registra en su propio evento.
            if (empty($cambios) || $modelo->wasChanged('deleted_at')) {
                return;
            }
            $antes = array_intersect_key($modelo->getPrevious(), $cambios);

            Actividad::registrar(
                $modelo->moduloDeActividad(),
                'editar',
                'Editó '.$modelo->descripcionCompletaActividad(),
                $modelo,
                $antes,
                $cambios
            );
        });

        static::deleting(function ($modelo) {
            if (! method_exists($modelo, 'isForceDeleting') || $modelo->isForceDeleting()) {
                throw new LogicException('La eliminación física no está permitida. Use el borrado lógico.');
            }
            if (auth()->id() && $modelo->tieneColumnaAuditoria('deleted_by')) {
                $modelo->forceFill(['deleted_by' => auth()->id()])->saveQuietly();
            }
        });

        static::deleted(function ($modelo) {
            Actividad::registrar(
                $modelo->moduloDeActividad(),
                'eliminar',
                // El modelo puede definir $textoEliminar (por ejemplo "Retiró del equipo a").
                property_exists($modelo, 'textoEliminar')
                    ? $modelo->textoEliminar.' "'.$modelo->descripcionActividad().'"'
                    : 'Envió a la Papelera '.$modelo->descripcionCompletaActividad(),
                $modelo
            );
        });

        if (method_exists(static::class, 'restoring')) {
            static::restoring(function ($modelo) {
                if ($modelo->tieneColumnaAuditoria('deleted_by')) {
                    $modelo->deleted_by = null;
                }
            });

            static::restored(function ($modelo) {
                Actividad::registrar(
                    $modelo->moduloDeActividad(),
                    'restaurar',
                    'Restauró desde la Papelera '.$modelo->descripcionCompletaActividad(),
                    $modelo
                );
            });
        }
    }

    public function moduloDeActividad(): string
    {
        return property_exists($this, 'moduloActividad')
            ? $this->moduloActividad
            : Str::snake(Str::plural(class_basename($this)));
    }

    public function descripcionActividad(): string
    {
        return (string) ($this->nombre ?? $this->getKey());
    }

    public function descripcionCompletaActividad(): string
    {
        $tipo = property_exists($this, 'tipoActividad') ? $this->tipoActividad : Str::lower(class_basename($this));

        return $tipo.' "'.$this->descripcionActividad().'"';
    }

    public function filtrarAuditables(array $valores): array
    {
        $ocultos = array_merge(static::$camposNoAuditables, $this->getHidden());

        return array_diff_key($valores, array_flip($ocultos));
    }

    public function tieneColumnaAuditoria(string $columna): bool
    {
        $tabla = $this->getTable();
        if (! isset(static::$columnasPorTabla[$tabla])) {
            static::$columnasPorTabla[$tabla] = Schema::getColumnListing($tabla);
        }

        return in_array($columna, static::$columnasPorTabla[$tabla], true);
    }
}
