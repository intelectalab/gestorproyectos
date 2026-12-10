<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Fase de la plantilla de un tipo de proyecto. Se edita nombre, descripcion y peso,
 * y se pueden agregar fases; no se eliminan (los proyectos guardan su origen).
 */
class Fase extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'fases';

    protected string $moduloActividad = 'fases';
    protected string $tipoActividad = 'la fase';

    protected $fillable = ['tipo_proyecto_id', 'orden', 'nombre', 'descripcion', 'peso'];

    protected function casts(): array
    {
        return ['orden' => 'integer', 'peso' => 'float'];
    }

    public function tipoProyecto(): BelongsTo
    {
        return $this->belongsTo(TipoProyecto::class, 'tipo_proyecto_id')->withTrashed();
    }

    public function entregables(): HasMany
    {
        return $this->hasMany(FaseEntregableBase::class, 'fase_id')->orderBy('orden')->orderBy('id');
    }
}
