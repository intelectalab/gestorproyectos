<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Informe de hito de una fase en un ciclo: analisis del consultor y cumplimiento de los
 * indicadores de la fase. Es la compuerta para aprobar la fase (ver FaseAprobacionController).
 */
class InformeHito extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'informes_hito';

    protected string $moduloActividad = 'entregables';
    protected string $tipoActividad = 'el informe de hito';

    public const ESTADOS = ['borrador' => 'Borrador', 'presentado' => 'Presentado', 'observado' => 'Observado', 'aprobado' => 'Aprobado'];

    protected $fillable = [
        'proyecto_fase_id', 'ciclo', 'estado', 'analisis', 'cumplimiento', 'trl_alcanzado',
        'presentado_por', 'presentado_at', 'revisado_por', 'revisado_at', 'comentario_revision',
    ];

    protected function casts(): array
    {
        return [
            'ciclo' => 'integer',
            'cumplimiento' => 'float',
            'trl_alcanzado' => 'integer',
            'presentado_at' => 'datetime',
            'revisado_at' => 'datetime',
        ];
    }

    public function fase(): BelongsTo
    {
        return $this->belongsTo(ProyectoFase::class, 'proyecto_fase_id')->withTrashed();
    }

    public function indicadores(): HasMany
    {
        return $this->hasMany(InformeHitoIndicador::class, 'informe_hito_id');
    }

    public function presentador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'presentado_por')->withTrashed();
    }

    public function revisor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revisado_por')->withTrashed();
    }

    public function descripcionActividad(): string
    {
        return ($this->fase?->nombre ?? '').' (ciclo '.$this->ciclo.') de '.($this->fase?->proyecto?->codigo ?? '');
    }
}
