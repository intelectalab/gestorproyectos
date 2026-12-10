<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Criterio de una rubrica. Los cambios se registran en el historial desde RubricaController. */
class RubricaCriterio extends Model
{
    use RegistraEliminador, SerializaFechas, SoftDeletes;

    protected $table = 'rubrica_criterios';

    protected $fillable = ['rubrica_id', 'nombre', 'descripcion', 'peso', 'orden'];

    protected function casts(): array
    {
        return ['peso' => 'float', 'orden' => 'integer'];
    }
}
