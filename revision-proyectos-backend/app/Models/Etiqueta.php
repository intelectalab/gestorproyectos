<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Etiqueta global editable. No se crea ni se elimina desde la interfaz:
 * solo se edita o se restaura a su valor original. Los cambios se registran
 * en el historial desde EtiquetaController.
 */
class Etiqueta extends Model
{
    use SerializaFechas;

    protected $table = 'etiquetas';

    protected $fillable = [
        'clave',
        'grupo',
        'singular',
        'plural',
        'genero',
        'singular_original',
        'plural_original',
        'genero_original',
        'descripcion',
        'orden',
        'updated_by',
    ];

    protected function casts(): array
    {
        return ['orden' => 'integer'];
    }

    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
