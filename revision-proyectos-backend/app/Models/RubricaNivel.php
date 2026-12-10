<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Nivel de logro de una rubrica (Inicio, En proceso, Logrado, Destacado). */
class RubricaNivel extends Model
{
    use RegistraEliminador, SerializaFechas, SoftDeletes;

    protected $table = 'rubrica_niveles';

    protected $fillable = ['rubrica_id', 'nombre', 'nota_min', 'nota_max', 'orden'];

    protected function casts(): array
    {
        return ['nota_min' => 'float', 'nota_max' => 'float', 'orden' => 'integer'];
    }
}
