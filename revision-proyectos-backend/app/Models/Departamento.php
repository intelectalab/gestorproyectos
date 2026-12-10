<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Departamento (ubigeo INEI de 2 digitos). Dato de referencia. */
class Departamento extends Model
{
    protected $table = 'departamentos';

    protected $keyType = 'string';

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = ['id', 'nombre'];

    public function provincias(): HasMany
    {
        return $this->hasMany(Provincia::class, 'departamento_id');
    }
}
