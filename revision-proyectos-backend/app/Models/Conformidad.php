<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Pedido de conformidad a la contraparte sobre un entregable, un resultado o el cierre
 * del proyecto. Cada pedido es una fila: el historial queda completo.
 */
class Conformidad extends Model
{
    use RegistraEliminador, SerializaFechas, SoftDeletes;

    protected $table = 'conformidades';

    public const ESTADOS = ['pendiente' => 'Pendiente', 'otorgada' => 'Otorgada', 'observada' => 'Observada'];

    /** Lo que se puede someter a conformidad: clave corta => modelo. */
    public const TIPOS = ['entregable' => Entregable::class, 'resultado' => Resultado::class, 'cierre' => Proyecto::class];

    protected $fillable = ['proyecto_id', 'conformable_type', 'conformable_id', 'estado', 'mensaje', 'solicitada_por', 'solicitada_at',
        'respondida_por', 'respondida_at', 'comentario'];

    protected function casts(): array
    {
        return ['solicitada_at' => 'datetime', 'respondida_at' => 'datetime'];
    }

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    public function conformable(): MorphTo
    {
        return $this->morphTo()->withTrashed();
    }

    public function solicitante(): BelongsTo
    {
        return $this->belongsTo(User::class, 'solicitada_por')->withTrashed();
    }

    public function respondedor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'respondida_por')->withTrashed();
    }

    /** 'entregable' | 'resultado' | 'cierre' */
    public function tipo(): string
    {
        return array_search($this->conformable_type, self::TIPOS, true) ?: 'entregable';
    }

    public function resumen(): array
    {
        return [
            'id' => $this->id,
            'estado' => $this->estado,
            'estado_nombre' => self::ESTADOS[$this->estado] ?? $this->estado,
            'mensaje' => $this->mensaje,
            'solicitada_por' => $this->solicitante?->nombre_completo ?? 'Sistema',
            'solicitada_at' => $this->solicitada_at?->format('Y-m-d H:i:s'),
            'respondida_por' => $this->respondedor?->nombre_completo,
            'respondida_at' => $this->respondida_at?->format('Y-m-d H:i:s'),
            'comentario' => $this->comentario,
        ];
    }
}
