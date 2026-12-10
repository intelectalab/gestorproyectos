<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;

class Configuracion extends Model
{
    use SerializaFechas;

    protected $table = 'configuraciones';

    protected $fillable = ['clave', 'valor', 'tipo', 'grupo', 'descripcion', 'es_publica', 'updated_by'];

    protected function casts(): array
    {
        return ['es_publica' => 'boolean'];
    }
}
