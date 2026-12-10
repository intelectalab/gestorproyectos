<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Declaracion de conflicto de interes de un jefe asignado a un proyecto.
 * tiene_conflicto null = pendiente. Si declara conflicto, un administrador
 * la atiende (reasigna o deja constancia de su decision).
 */
class DeclaracionConflicto extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'declaraciones_conflicto';

    protected string $moduloActividad = 'proyectos';
    protected string $tipoActividad = 'la declaración de conflicto de';

    protected $fillable = ['proyecto_integrante_id', 'tiene_conflicto', 'descripcion', 'declarado_at', 'atendido_por', 'atendido_at', 'resolucion'];

    protected function casts(): array
    {
        return ['tiene_conflicto' => 'boolean', 'declarado_at' => 'datetime', 'atendido_at' => 'datetime'];
    }

    public function integrante(): BelongsTo
    {
        return $this->belongsTo(ProyectoIntegrante::class, 'proyecto_integrante_id')->withTrashed();
    }

    public function atendidoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'atendido_por')->withTrashed();
    }

    public function descripcionActividad(): string
    {
        return $this->integrante?->descripcionActividad() ?? (string) $this->id;
    }

    /** pendiente | sin_conflicto | con_conflicto | atendido */
    public function estado(): string
    {
        return match (true) {
            $this->tiene_conflicto === null => 'pendiente',
            ! $this->tiene_conflicto => 'sin_conflicto',
            $this->atendido_at !== null => 'atendido',
            default => 'con_conflicto',
        };
    }
}
