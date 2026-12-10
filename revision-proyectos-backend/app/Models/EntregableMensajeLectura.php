<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Quien leyo un mensaje del hilo de revision y cuando. Solo insercion. */
class EntregableMensajeLectura extends Model
{
    use SerializaFechas;

    protected $table = 'entregable_mensaje_lecturas';

    protected $fillable = ['mensaje_id', 'user_id', 'leido_at'];

    protected function casts(): array
    {
        return ['leido_at' => 'datetime'];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }
}
