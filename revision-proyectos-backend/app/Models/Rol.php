<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Rol extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'roles';

    protected string $moduloActividad = 'roles';
    protected string $tipoActividad = 'el rol';

    protected $fillable = [
        'slug',
        'nombre',
        'etiqueta_clave',
        'descripcion',
        'icono',
        'es_sistema',
        'visible_login',
        'orden',
        'activo',
    ];

    protected $appends = ['nombre_visible'];

    protected function casts(): array
    {
        return [
            'es_sistema' => 'boolean',
            'visible_login' => 'boolean',
            'activo' => 'boolean',
            'orden' => 'integer',
        ];
    }

    public function usuarios(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'rol_user', 'rol_id', 'user_id')->withTimestamps()->wherePivotNull('deleted_at');
    }

    public function modulos(): BelongsToMany
    {
        return $this->belongsToMany(Modulo::class, 'rol_modulo', 'rol_id', 'modulo_id')
            ->withPivot(['puede_ver', 'puede_crear', 'puede_editar', 'puede_eliminar'])
            ->withTimestamps();
    }

    /** Nombre que ve el usuario: de la etiqueta si es rol del sistema. */
    public function getNombreVisibleAttribute(): string
    {
        return $this->etiqueta_clave ? etiqueta($this->etiqueta_clave, 'singular', $this->nombre) : $this->nombre;
    }

    public function descripcionActividad(): string
    {
        return $this->nombre_visible;
    }
}
