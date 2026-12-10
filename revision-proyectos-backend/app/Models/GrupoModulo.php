<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class GrupoModulo extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'grupo_modulos';

    protected string $moduloActividad = 'roles';
    protected string $tipoActividad = 'el grupo de menú';

    protected $fillable = ['nombre', 'icono', 'orden', 'activo'];

    protected function casts(): array
    {
        return ['activo' => 'boolean', 'orden' => 'integer'];
    }

    public function modulos(): HasMany
    {
        return $this->hasMany(Modulo::class, 'grupo_modulo_id');
    }
}
