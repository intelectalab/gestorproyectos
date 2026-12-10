<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Nota de un criterio. Guarda copia del nombre y peso del criterio. */
class CalificacionDetalle extends Model
{
    use RegistraEliminador, SoftDeletes;

    protected $table = 'calificacion_detalles';

    protected $fillable = ['calificacion_id', 'rubrica_criterio_id', 'criterio', 'peso', 'nota'];

    protected function casts(): array
    {
        return ['peso' => 'float', 'nota' => 'float'];
    }
}
