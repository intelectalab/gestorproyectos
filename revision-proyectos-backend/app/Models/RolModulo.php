<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Permisos de un rol sobre un modulo. Los cambios se registran en el historial
 * desde RolController (un solo registro por guardado de la matriz).
 */
class RolModulo extends Model
{
    protected $table = 'rol_modulo';

    protected $fillable = ['rol_id', 'modulo_id', 'puede_ver', 'puede_crear', 'puede_editar', 'puede_eliminar'];

    protected function casts(): array
    {
        return [
            'puede_ver' => 'boolean',
            'puede_crear' => 'boolean',
            'puede_editar' => 'boolean',
            'puede_eliminar' => 'boolean',
        ];
    }
}
