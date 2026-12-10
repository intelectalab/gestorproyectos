<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Actividad o hito del cronograma de un proyecto. */
class CronogramaActividad extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'cronograma_actividades';

    protected string $moduloActividad = 'cronograma';
    protected string $tipoActividad = 'la actividad';

    /** Estado visible calculado: completada, atrasada, en_riesgo, en_curso, por_iniciar. */
    public const ESTADOS = [
        'completada' => 'Completada',
        'atrasada' => 'Atrasada',
        'en_riesgo' => 'Por vencer',
        'en_curso' => 'En curso',
        'por_iniciar' => 'Por iniciar',
    ];

    protected $fillable = [
        'proyecto_id', 'proyecto_fase_id', 'nombre', 'descripcion', 'es_hito', 'fecha_inicio', 'fecha_fin',
        'base_inicio', 'base_fin', 'responsable_id', 'avance', 'orden',
    ];

    protected function casts(): array
    {
        return [
            'es_hito' => 'boolean',
            'fecha_inicio' => 'date',
            'fecha_fin' => 'date',
            'base_inicio' => 'date',
            'base_fin' => 'date',
            'avance' => 'integer',
            'orden' => 'integer',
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

    public function responsable(): BelongsTo
    {
        return $this->belongsTo(User::class, 'responsable_id')->withTrashed();
    }

    public function reprogramaciones(): HasMany
    {
        return $this->hasMany(CronogramaReprogramacion::class, 'actividad_id')->orderByDesc('id');
    }

    /** Estado segun avance y fechas; diasAviso = umbral de "por vencer". */
    public function estado(int $diasAviso = 5): string
    {
        $hoy = now()->startOfDay();

        return match (true) {
            $this->avance >= 100 => 'completada',
            $this->fecha_fin->lt($hoy) => 'atrasada',
            (int) $hoy->diffInDays($this->fecha_fin, false) <= $diasAviso && $this->fecha_inicio->lte($hoy->copy()->addDays($diasAviso)) => 'en_riesgo',
            $this->fecha_inicio->lte($hoy) => 'en_curso',
            default => 'por_iniciar',
        };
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
