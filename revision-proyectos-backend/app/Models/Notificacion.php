<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Aviso para una persona. No pasa por el historial de actividad: es un
 * efecto de otras acciones que ya se registran alli.
 */
class Notificacion extends Model
{
    use RegistraEliminador, SerializaFechas, SoftDeletes;

    protected $table = 'notificaciones';

    protected $fillable = ['user_id', 'tipo', 'titulo', 'mensaje', 'url', 'proyecto_id', 'clave', 'leida_at', 'correo_enviado_at'];

    protected function casts(): array
    {
        return ['leida_at' => 'datetime', 'correo_enviado_at' => 'datetime'];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    public function resumen(): array
    {
        return [
            'id' => $this->id,
            'tipo' => $this->tipo,
            'icono' => config("notificaciones.tipos.{$this->tipo}.3", 'Bell'),
            'titulo' => $this->titulo,
            'mensaje' => $this->mensaje,
            'url' => $this->url,
            'proyecto' => $this->proyecto?->codigo,
            'leida' => $this->leida_at !== null,
            'fecha' => $this->created_at?->format('Y-m-d H:i:s'),
        ];
    }
}
