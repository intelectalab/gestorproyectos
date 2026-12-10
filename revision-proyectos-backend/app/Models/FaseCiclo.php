<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphOne;

/** Aprobacion (y reapertura, si la hubo) de un ciclo de una fase del proyecto. */
class FaseCiclo extends Model
{
    use RegistraActividad, SerializaFechas;

    protected $table = 'fase_ciclos';

    protected string $moduloActividad = 'entregables';
    protected string $tipoActividad = 'el ciclo de la fase';

    protected $fillable = [
        'proyecto_fase_id', 'ciclo', 'nota', 'comentario', 'aprobado_por', 'aprobado_at',
        'reabierto_por', 'reabierto_at', 'motivo_reapertura',
    ];

    protected function casts(): array
    {
        return ['ciclo' => 'integer', 'nota' => 'float', 'aprobado_at' => 'datetime', 'reabierto_at' => 'datetime'];
    }

    public function fase(): BelongsTo
    {
        return $this->belongsTo(ProyectoFase::class, 'proyecto_fase_id')->withTrashed();
    }

    public function aprobador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'aprobado_por')->withTrashed();
    }

    public function reabridor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reabierto_por')->withTrashed();
    }

    public function calificacion(): MorphOne
    {
        return $this->morphOne(Calificacion::class, 'calificable')->latestOfMany();
    }

    public function descripcionActividad(): string
    {
        return ($this->fase?->nombre ?? '').' ciclo '.$this->ciclo.' de '.($this->fase?->proyecto?->codigo ?? '');
    }
}
