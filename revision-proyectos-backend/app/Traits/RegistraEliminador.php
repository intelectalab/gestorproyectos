<?php

namespace App\Traits;

use LogicException;

/**
 * Para modelos con borrado logico que no registran actividad (detalles de otro
 * registro y avisos personales): guarda quien elimino en deleted_by y lo limpia
 * al restaurar. Tambien impide la eliminacion fisica.
 */
trait RegistraEliminador
{
    public static function bootRegistraEliminador(): void
    {
        static::deleting(function ($modelo) {
            if ($modelo->isForceDeleting()) {
                throw new LogicException('La eliminación física no está permitida. Use el borrado lógico.');
            }
            if (auth()->id()) {
                $modelo->forceFill(['deleted_by' => auth()->id()])->saveQuietly();
            }
        });

        static::restoring(function ($modelo) {
            $modelo->deleted_by = null;
        });
    }
}
