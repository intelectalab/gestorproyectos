<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;

/**
 * Intento de inicio de sesion. Solo insercion.
 */
class IntentoAcceso extends Model
{
    use SerializaFechas;

    protected $table = 'intentos_acceso';

    public const UPDATED_AT = null;

    protected $fillable = ['usuario', 'user_id', 'rol_id', 'ip', 'user_agent', 'exitoso', 'motivo', 'created_at'];

    protected function casts(): array
    {
        return ['exitoso' => 'boolean', 'created_at' => 'datetime'];
    }
}
