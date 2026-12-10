<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Resultado (producto) de un proyecto: articulo, prototipo, software... con evidencias. */
class Resultado extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'resultados';

    protected string $moduloActividad = 'proyectos';
    protected string $tipoActividad = 'el resultado';

    protected $fillable = ['proyecto_id', 'proyecto_fase_id', 'tipo_resultado_id', 'titulo', 'descripcion', 'fecha', 'enlace', 'es_publico',
        'requiere_conformidad', 'conformidad_estado'];

    protected function casts(): array
    {
        return ['fecha' => 'date', 'es_publico' => 'boolean', 'requiere_conformidad' => 'boolean'];
    }

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    public function fase(): BelongsTo
    {
        return $this->belongsTo(ProyectoFase::class, 'proyecto_fase_id')->withTrashed();
    }

    public function tipo(): BelongsTo
    {
        return $this->belongsTo(CatalogoItem::class, 'tipo_resultado_id')->withTrashed();
    }

    public function evidencias(): MorphMany
    {
        return $this->morphMany(Archivo::class, 'archivable')->where('categoria', 'resultado')->orderBy('id');
    }

    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by')->withTrashed();
    }

    public function descripcionActividad(): string
    {
        return $this->titulo.' ('.($this->proyecto?->codigo ?? '').')';
    }

    public function validarRestauracion(): ?string
    {
        return $this->proyecto?->trashed() ? 'Primero restaure el proyecto '.$this->proyecto->codigo.'.' : null;
    }
}
