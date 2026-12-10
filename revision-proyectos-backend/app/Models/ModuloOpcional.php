<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;

/**
 * Modulo opcional del sistema (contraparte, etica, trl, visitas, ctivitae).
 * Lista fija: solo se enciende o se apaga; al apagarlo los datos se conservan.
 */
class ModuloOpcional extends Model
{
    use SerializaFechas;

    protected $table = 'modulos_opcionales';

    protected $fillable = ['clave', 'nombre', 'descripcion', 'activo', 'orden', 'updated_by'];

    protected function casts(): array
    {
        return ['activo' => 'boolean', 'orden' => 'integer'];
    }
}
