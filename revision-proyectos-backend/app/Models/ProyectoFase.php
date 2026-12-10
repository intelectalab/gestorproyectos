<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Fase de un proyecto (copia de la plantilla con fechas propias). */
class ProyectoFase extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'proyecto_fases';

    protected string $moduloActividad = 'proyectos';
    protected string $tipoActividad = 'la fase';

    public const ESTADOS = [
        'no_iniciada' => 'No iniciada',
        'en_curso' => 'En curso',
        'en_revision' => 'En revisión',
        'reabierta' => 'Reabierta',
        'aprobada' => 'Aprobada',
    ];

    /** Estados en los que se trabaja la fase (es la fase actual del proyecto). */
    public const ACTIVAS = ['en_curso', 'en_revision', 'reabierta'];

    protected $fillable = ['proyecto_id', 'fase_id', 'orden', 'nombre', 'peso', 'fecha_inicio', 'fecha_fin',
        'fecha_inicio_real', 'fecha_fin_real', 'estado', 'ciclo_actual'];

    protected function casts(): array
    {
        return ['fecha_inicio' => 'date', 'fecha_fin' => 'date', 'fecha_inicio_real' => 'date', 'fecha_fin_real' => 'date',
            'peso' => 'float', 'orden' => 'integer', 'ciclo_actual' => 'integer'];
    }

    public function esActiva(): bool
    {
        return in_array($this->estado, self::ACTIVAS, true);
    }

    /** Estado de trabajo de la fase cuando no esta lista para aprobar. */
    public function estadoDeTrabajo(): string
    {
        return $this->ciclo_actual > 1 ? 'reabierta' : 'en_curso';
    }

    public function scopeActiva(Builder $consulta): Builder
    {
        return $consulta->whereIn('estado', self::ACTIVAS);
    }

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    public function ciclos(): HasMany
    {
        return $this->hasMany(FaseCiclo::class, 'proyecto_fase_id')->orderBy('ciclo');
    }

    public function entregables(): HasMany
    {
        return $this->hasMany(Entregable::class, 'proyecto_fase_id');
    }

    public function descripcionActividad(): string
    {
        return $this->nombre.' de '.($this->proyecto?->codigo ?? '');
    }
}
