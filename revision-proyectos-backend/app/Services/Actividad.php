<?php

namespace App\Services;

use App\Models\RegistroActividad;
use Illuminate\Database\Eloquent\Model;

/**
 * Inserta filas en el historial de actividad. Lo usa el trait RegistraActividad
 * y los controladores para acciones que no son de un modelo (login, permisos, etc.).
 */
class Actividad
{
    public static function registrar(
        string $modulo,
        string $accion,
        string $descripcion,
        ?Model $modelo = null,
        ?array $antes = null,
        ?array $despues = null,
        ?int $usuarioId = null,
        ?int $rolId = null
    ): void {
        $request = request();
        $usuario = $request?->user();
        $token = $usuario?->currentAccessToken();

        RegistroActividad::create([
            'user_id' => $usuarioId ?? $usuario?->id,
            'rol_id' => $rolId ?? ($token->rol_id ?? null),
            // En una sesion de soporte queda registrado el administrador real.
            'impersonado_por' => $token->impersonado_por ?? null,
            'ip' => $request?->ip(),
            'user_agent' => substr((string) $request?->userAgent(), 0, 255) ?: null,
            'modulo' => $modulo,
            'accion' => $accion,
            'auditable_type' => $modelo ? $modelo::class : null,
            'auditable_id' => $modelo?->getKey(),
            'descripcion' => mb_substr($descripcion, 0, 500),
            'valores_anteriores' => $antes ?: null,
            'valores_nuevos' => $despues ?: null,
            'created_at' => now(),
        ]);
    }
}
