<?php

namespace App\Models;

use Laravel\Sanctum\PersonalAccessToken as SanctumToken;

/**
 * Token de Sanctum con el rol activo, la IP y el navegador de la sesion.
 */
class PersonalAccessToken extends SanctumToken
{
    protected $fillable = ['name', 'token', 'abilities', 'expires_at', 'rol_id', 'ip', 'user_agent', 'impersonado_por', 'motivo_soporte', 'recordar'];

    protected function casts(): array
    {
        return [...parent::casts(), 'recordar' => 'boolean'];
    }
}
