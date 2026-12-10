<?php

namespace App\Traits;

use App\Exceptions\RegistroEnPapeleraException;
use Illuminate\Validation\ValidationException;

/**
 * Validacion de datos unicos en el servidor, incluyendo los registros que estan
 * en la Papelera (la llave unica de la base tambien los incluye).
 */
trait ValidaUnicidad
{
    /**
     * @param  class-string  $modelo
     * @param  array  $reglas  ['campo' => ['condiciones' => [...], 'nombre' => 'correo electrónico']]
     * @param  string  $tipoPapelera  clave del tipo en config/papelera.php
     * @param  string  $sujeto  texto como "un usuario"
     */
    protected function validarUnicos(string $modelo, array $reglas, string $tipoPapelera, string $sujeto, ?int $ignorarId = null): void
    {
        $errores = [];

        foreach ($reglas as $campo => $regla) {
            $consulta = $modelo::withTrashed()->where($regla['condiciones']);
            if ($ignorarId) {
                $consulta->where('id', '!=', $ignorarId);
            }
            $existente = $consulta->first();
            if (! $existente) {
                continue;
            }

            if ($existente->trashed()) {
                throw new RegistroEnPapeleraException(
                    $campo,
                    'Ya existe '.$sujeto.' con este '.$regla['nombre'].', pero está en la Papelera (eliminado el '
                        .$existente->deleted_at->format('d/m/Y').'). Restáurelo desde la Papelera en lugar de crear uno nuevo.',
                    $tipoPapelera,
                    $existente->id
                );
            }

            $errores[$campo] = 'Ya existe '.$sujeto.' con este '.$regla['nombre'].': '.$existente->descripcionActividad().'.';
        }

        if ($errores) {
            throw ValidationException::withMessages($errores);
        }
    }
}
