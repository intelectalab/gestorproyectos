<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Participante de un acta. Sus cambios se registran en el historial del acta. */
class ActaParticipante extends Model
{
    use RegistraEliminador, SerializaFechas, SoftDeletes;

    protected $table = 'acta_participantes';

    protected $fillable = ['acta_id', 'user_id', 'entidad_contacto_id', 'nombre', 'cargo', 'lectura_at', 'lectura_marcada_por'];

    protected function casts(): array
    {
        return ['lectura_at' => 'datetime'];
    }

    public function acta(): BelongsTo
    {
        return $this->belongsTo(Acta::class, 'acta_id');
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }

    public function contacto(): BelongsTo
    {
        return $this->belongsTo(EntidadContacto::class, 'entidad_contacto_id')->withTrashed();
    }

    public function marcadoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'lectura_marcada_por')->withTrashed();
    }
}
