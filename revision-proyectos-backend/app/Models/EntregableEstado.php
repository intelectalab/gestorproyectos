<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Cambio de estado de un entregable. Solo insercion. */
class EntregableEstado extends Model
{
    use SerializaFechas;

    protected $table = 'entregable_estados';

    public const UPDATED_AT = null;

    protected $fillable = ['entregable_id', 'estado_anterior', 'estado_nuevo', 'user_id', 'mensaje_id', 'comentario', 'created_at'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }
}
