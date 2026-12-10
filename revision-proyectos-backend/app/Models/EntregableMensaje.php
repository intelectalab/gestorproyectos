<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Mensaje del hilo de un entregable. No se edita ni se elimina: el hilo es el
 * registro de la revision. Sus adjuntos estan en archivos (categoria 'adjunto').
 */
class EntregableMensaje extends Model
{
    use RegistraEliminador, SerializaFechas, SoftDeletes;

    protected $table = 'entregable_mensajes';

    protected $fillable = ['entregable_id', 'user_id', 'parent_id', 'contenido', 'estado_resultante'];

    public function entregable(): BelongsTo
    {
        return $this->belongsTo(Entregable::class, 'entregable_id')->withTrashed();
    }

    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }

    public function lecturas(): HasMany
    {
        return $this->hasMany(EntregableMensajeLectura::class, 'mensaje_id');
    }

    public function adjuntos(): MorphMany
    {
        return $this->morphMany(Archivo::class, 'archivable')->where('categoria', 'adjunto')->orderBy('id');
    }

    public function descripcionActividad(): string
    {
        return 'mensaje de '.($this->autor?->nombre_completo ?? '').' en '.($this->entregable?->titulo ?? '');
    }
}
