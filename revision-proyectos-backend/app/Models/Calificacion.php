<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Calificacion con rubrica de un entregable o de un ciclo de fase.
 * Se registra en el historial desde el servicio Calificador.
 */
class Calificacion extends Model
{
    use RegistraEliminador, SerializaFechas, SoftDeletes;

    protected $table = 'calificaciones';

    protected $fillable = ['calificable_type', 'calificable_id', 'rubrica_id', 'evaluador_id', 'nota_final', 'nivel', 'comentario'];

    protected function casts(): array
    {
        return ['nota_final' => 'float'];
    }

    public function calificable(): MorphTo
    {
        return $this->morphTo();
    }

    public function detalles(): HasMany
    {
        return $this->hasMany(CalificacionDetalle::class, 'calificacion_id')->orderBy('id');
    }

    public function evaluador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'evaluador_id')->withTrashed();
    }

    public function resumen(): array
    {
        $this->loadMissing(['detalles', 'evaluador:id,nombres,apellidos']);

        return [
            'nota' => $this->nota_final,
            'nivel' => $this->nivel,
            'comentario' => $this->comentario,
            'evaluador' => $this->evaluador?->nombre_completo,
            'fecha' => $this->created_at?->format('Y-m-d H:i:s'),
            'detalles' => $this->detalles->map(fn ($d) => ['criterio' => $d->criterio, 'peso' => (float) $d->peso, 'nota' => (float) $d->nota])->values(),
        ];
    }
}
