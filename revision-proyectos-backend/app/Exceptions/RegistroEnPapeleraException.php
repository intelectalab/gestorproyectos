<?php

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;

/**
 * Se lanza cuando un dato unico (documento, correo, RUC...) pertenece a un
 * registro que esta en la Papelera. El frontend muestra un aviso especial.
 */
class RegistroEnPapeleraException extends Exception
{
    public function __construct(
        private string $campo,
        string $mensaje,
        private string $tipo,
        private int $registroId
    ) {
        parent::__construct($mensaje);
    }

    public function render(): JsonResponse
    {
        return response()->json([
            'message' => $this->getMessage(),
            'errors' => [$this->campo => [$this->getMessage()]],
            'en_papelera' => true,
            'papelera' => ['tipo' => $this->tipo, 'id' => $this->registroId],
        ], 422);
    }
}
