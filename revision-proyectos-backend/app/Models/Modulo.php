<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Modulo extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'modulos';

    protected string $moduloActividad = 'roles';
    protected string $tipoActividad = 'el módulo';

    protected $fillable = [
        'grupo_modulo_id',
        'nombre',
        'etiqueta_clave',
        'slug',
        'ruta',
        'icono',
        'orden',
        'solo_superadmin',
        'activo',
    ];

    /** Modulos que solo puede tener el rol administrador, aunque se marquen en otro rol. */
    public const SOLO_ADMINISTRADOR = ['papelera', 'seguridad'];

    protected $appends = ['nombre_visible'];

    protected function casts(): array
    {
        return ['solo_superadmin' => 'boolean', 'activo' => 'boolean', 'orden' => 'integer'];
    }

    public function grupo(): BelongsTo
    {
        return $this->belongsTo(GrupoModulo::class, 'grupo_modulo_id');
    }

    public function getNombreVisibleAttribute(): string
    {
        return $this->etiqueta_clave ? etiqueta($this->etiqueta_clave, 'singular', $this->nombre) : $this->nombre;
    }
}
