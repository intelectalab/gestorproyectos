<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Valor medido de un indicador. Su evidencia esta en archivos (categoria 'evidencia'). */
class IndicadorMedicion extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'indicador_mediciones';

    protected string $moduloActividad = 'indicadores';
    protected string $tipoActividad = 'la medición';

    protected $fillable = ['indicador_id', 'fecha', 'valor', 'comentario'];

    protected function casts(): array
    {
        return ['fecha' => 'date', 'valor' => 'float'];
    }

    public function indicador(): BelongsTo
    {
        return $this->belongsTo(Indicador::class, 'indicador_id')->withTrashed();
    }

    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by')->withTrashed();
    }

    public function evidencias(): MorphMany
    {
        return $this->morphMany(Archivo::class, 'archivable')->where('categoria', 'evidencia')->orderBy('id');
    }

    public function descripcionActividad(): string
    {
        return $this->valor.' '.($this->indicador?->unidad ?? '').' del '.$this->fecha?->format('d/m/Y').' en "'.($this->indicador?->nombre ?? '').'"';
    }

    public function validarRestauracion(): ?string
    {
        return $this->indicador?->trashed() ? 'Primero restaure el indicador "'.$this->indicador->nombre.'".' : null;
    }
}
