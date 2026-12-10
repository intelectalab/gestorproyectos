<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphOne;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Entregable de una fase, o hilo de consulta (tipo = consulta). */
class Entregable extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'entregables';

    protected string $moduloActividad = 'entregables';
    protected string $tipoActividad = 'el entregable';

    public const ESTADOS = [
        'pendiente' => 'Pendiente',
        'revision' => 'En revisión',
        'observado' => 'Observado',
        'completado' => 'Completado',
    ];

    protected $fillable = [
        'proyecto_id', 'proyecto_fase_id', 'ciclo', 'tipo', 'titulo', 'tipo_entregable_id', 'instrucciones',
        'fecha_limite', 'obligatorio', 'rubrica_id', 'estado', 'nota', 'fase_entregable_base_id', 'completado_at',
        'requiere_conformidad', 'conformidad_estado',
    ];

    protected function casts(): array
    {
        return [
            'fecha_limite' => 'date',
            'obligatorio' => 'boolean',
            'requiere_conformidad' => 'boolean',
            'nota' => 'float',
            'ciclo' => 'integer',
            'completado_at' => 'datetime',
        ];
    }

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    public function fase(): BelongsTo
    {
        return $this->belongsTo(ProyectoFase::class, 'proyecto_fase_id')->withTrashed();
    }

    public function tipoEntregable(): BelongsTo
    {
        return $this->belongsTo(CatalogoItem::class, 'tipo_entregable_id')->withTrashed();
    }

    public function rubrica(): BelongsTo
    {
        return $this->belongsTo(Rubrica::class, 'rubrica_id')->withTrashed();
    }

    public function asignados(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'entregable_asignados', 'entregable_id', 'user_id')->withTimestamps()->wherePivotNull('deleted_at')->withTrashed();
    }

    public function mensajes(): HasMany
    {
        return $this->hasMany(EntregableMensaje::class, 'entregable_id')->orderBy('id');
    }

    public function estados(): HasMany
    {
        return $this->hasMany(EntregableEstado::class, 'entregable_id')->orderBy('id');
    }

    public function calificacion(): MorphOne
    {
        return $this->morphOne(Calificacion::class, 'calificable')->latestOfMany();
    }

    public function esConsulta(): bool
    {
        return $this->tipo === 'consulta';
    }

    /** Vencido: tiene fecha limite pasada y no esta completado. */
    public function vencido(): bool
    {
        return $this->fecha_limite && $this->estado !== 'completado' && $this->fecha_limite->lt(now()->startOfDay());
    }

    /** En la bitacora una consulta se nombra como tal, no como entregable. */
    public function descripcionCompletaActividad(): string
    {
        return ($this->esConsulta() ? 'la consulta' : $this->tipoActividad).' "'.$this->descripcionActividad().'"';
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
