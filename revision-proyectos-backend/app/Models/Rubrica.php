<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Rubrica extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'rubricas';

    protected string $moduloActividad = 'fases';
    protected string $tipoActividad = 'la rúbrica';

    protected $fillable = ['nombre', 'descripcion', 'escala_min', 'escala_max', 'es_predeterminada', 'activo'];

    protected function casts(): array
    {
        return ['escala_min' => 'float', 'escala_max' => 'float', 'es_predeterminada' => 'boolean', 'activo' => 'boolean'];
    }

    public function criterios(): HasMany
    {
        return $this->hasMany(RubricaCriterio::class, 'rubrica_id')->orderBy('orden')->orderBy('id');
    }

    public function niveles(): HasMany
    {
        return $this->hasMany(RubricaNivel::class, 'rubrica_id')->orderBy('nota_min');
    }
}
