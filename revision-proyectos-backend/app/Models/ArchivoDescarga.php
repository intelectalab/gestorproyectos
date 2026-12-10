<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Registro de una descarga de archivo. Solo se agrega: no se edita ni se elimina. */
class ArchivoDescarga extends Model
{
    use SerializaFechas;

    protected $table = 'archivo_descargas';

    public const UPDATED_AT = null;

    protected $fillable = ['archivo_id', 'user_id', 'ip', 'agente'];

    public function archivo(): BelongsTo
    {
        return $this->belongsTo(Archivo::class, 'archivo_id')->withTrashed();
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }
}
