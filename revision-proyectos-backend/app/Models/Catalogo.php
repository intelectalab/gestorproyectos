<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Tipo de catalogo. Lo define el sistema (no se crea ni elimina desde la interfaz).
 */
class Catalogo extends Model
{
    use SerializaFechas;

    protected $table = 'catalogos';

    protected $fillable = ['codigo', 'nombre', 'descripcion', 'orden'];

    protected function casts(): array
    {
        return ['orden' => 'integer'];
    }

    public function items(): HasMany
    {
        return $this->hasMany(CatalogoItem::class, 'catalogo_id');
    }
}
