<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Indicador de resultado del proyecto. */
class Indicador extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'indicadores';

    protected string $moduloActividad = 'indicadores';
    protected string $tipoActividad = 'el indicador';

    protected $fillable = ['proyecto_id', 'proyecto_fase_id', 'nombre', 'unidad', 'linea_base', 'meta', 'fecha_meta', 'medio_verificacion', 'orden'];

    protected function casts(): array
    {
        return ['linea_base' => 'float', 'meta' => 'float', 'fecha_meta' => 'date', 'orden' => 'integer'];
    }

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    /** Fase cuyo informe de hito evalua este indicador (null = indicador general del proyecto). */
    public function fase(): BelongsTo
    {
        return $this->belongsTo(ProyectoFase::class, 'proyecto_fase_id')->withTrashed();
    }

    public function mediciones(): HasMany
    {
        return $this->hasMany(IndicadorMedicion::class, 'indicador_id')->orderByDesc('fecha')->orderByDesc('id');
    }

    public function ultimaMedicion(): HasOne
    {
        return $this->hasOne(IndicadorMedicion::class, 'indicador_id')->ofMany(['fecha' => 'max', 'id' => 'max']);
    }

    /**
     * Cumplimiento de la meta en %: (valor - linea base) / (meta - linea base).
     * Sirve para metas que suben o que bajan. Si la meta es igual a la linea
     * base (mantener), es 100 % cuando el valor no se aleja de ella.
     */
    public function cumplimiento(?float $valor): ?int
    {
        if ($valor === null) {
            return null;
        }
        $rango = $this->meta - $this->linea_base;
        if (abs($rango) < 0.000001) {
            return abs($valor - $this->meta) < 0.000001 ? 100 : 0;
        }

        return (int) max(0, min(100, round(($valor - $this->linea_base) / $rango * 100)));
    }

    public function descripcionActividad(): string
    {
        return $this->nombre.' ('.($this->proyecto?->codigo ?? '').')';
    }

    public function validarRestauracion(): ?string
    {
        return $this->proyecto?->trashed() ? 'Primero restaure el proyecto '.$this->proyecto->codigo.'.' : null;
    }
}
