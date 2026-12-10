<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Solicitud de cambio de fechas de una actividad. No se edita ni se elimina:
 * queda como historial. Se registra en la actividad desde el controlador.
 */
class CronogramaReprogramacion extends Model
{
    use RegistraEliminador, SerializaFechas, SoftDeletes;

    protected $table = 'cronograma_reprogramaciones';

    public const ESTADOS = ['pendiente' => 'Pendiente', 'aprobada' => 'Aprobada', 'rechazada' => 'Rechazada'];

    protected $fillable = [
        'actividad_id', 'solicitado_por', 'inicio_anterior', 'fin_anterior', 'inicio_nuevo', 'fin_nuevo',
        'motivo', 'estado', 'resuelto_por', 'resuelto_at', 'respuesta',
    ];

    protected function casts(): array
    {
        return [
            'inicio_anterior' => 'date',
            'fin_anterior' => 'date',
            'inicio_nuevo' => 'date',
            'fin_nuevo' => 'date',
            'resuelto_at' => 'datetime',
        ];
    }

    public function actividad(): BelongsTo
    {
        return $this->belongsTo(CronogramaActividad::class, 'actividad_id')->withTrashed();
    }

    public function solicitante(): BelongsTo
    {
        return $this->belongsTo(User::class, 'solicitado_por')->withTrashed();
    }

    public function resolutor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resuelto_por')->withTrashed();
    }
}
