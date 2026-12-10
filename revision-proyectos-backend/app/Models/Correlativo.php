<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Ultimo numero usado por tipo y anio. Lo maneja App\Services\Correlativos. */
class Correlativo extends Model
{
    protected $table = 'correlativos';

    protected $fillable = ['tipo', 'anio', 'ultimo'];

    protected function casts(): array
    {
        return ['anio' => 'integer', 'ultimo' => 'integer'];
    }
}
