<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Tipo de proyecto (Investigacion-accion, Desarrollo tecnologico...), con su plantilla de fases. */
class TipoProyecto extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'tipos_proyecto';

    protected string $moduloActividad = 'fases';
    protected string $tipoActividad = 'el tipo de proyecto';

    protected $fillable = ['nombre', 'descripcion', 'activo', 'orden'];

    protected function casts(): array
    {
        return ['activo' => 'boolean', 'orden' => 'integer'];
    }

    public function fases(): HasMany
    {
        return $this->hasMany(Fase::class, 'tipo_proyecto_id')->orderBy('orden');
    }

    public function proyectos(): HasMany
    {
        return $this->hasMany(Proyecto::class, 'tipo_proyecto_id');
    }

    public function descripcionActividad(): string
    {
        return $this->nombre;
    }
}
