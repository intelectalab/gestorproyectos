<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Distrito (ubigeo INEI de 6 digitos). Dato de referencia. */
class Distrito extends Model
{
    protected $table = 'distritos';

    protected $keyType = 'string';

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = ['id', 'provincia_id', 'departamento_id', 'nombre'];

    public function provincia(): BelongsTo
    {
        return $this->belongsTo(Provincia::class, 'provincia_id');
    }

    public function departamento(): BelongsTo
    {
        return $this->belongsTo(Departamento::class, 'departamento_id');
    }

    /** "ICA / ICA / SUBTANJALLA" */
    public function ubicacionCompleta(): string
    {
        return implode(' / ', array_filter([$this->departamento?->nombre, $this->provincia?->nombre, $this->nombre]));
    }
}
