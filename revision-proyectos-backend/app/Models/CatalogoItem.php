<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class CatalogoItem extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'catalogo_items';

    protected string $moduloActividad = 'catalogos';
    protected string $tipoActividad = 'el elemento de catálogo';

    protected $fillable = ['catalogo_id', 'nombre', 'orden', 'activo'];

    protected function casts(): array
    {
        return ['activo' => 'boolean', 'orden' => 'integer'];
    }

    public function catalogo(): BelongsTo
    {
        return $this->belongsTo(Catalogo::class, 'catalogo_id');
    }

    public function descripcionActividad(): string
    {
        $catalogo = $this->catalogo()->value('nombre');

        return $this->nombre.($catalogo ? ' ('.$catalogo.')' : '');
    }
}
