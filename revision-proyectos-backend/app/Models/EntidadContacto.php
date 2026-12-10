<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class EntidadContacto extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'entidad_contactos';

    protected string $moduloActividad = 'entidades';
    protected string $tipoActividad = 'el contacto';

    protected $fillable = ['entidad_id', 'nombres', 'cargo', 'email', 'celular', 'telefono', 'es_principal'];

    protected function casts(): array
    {
        return ['es_principal' => 'boolean'];
    }

    /** Cuenta de contraparte creada con "Dar acceso" (modulo contraparte). */
    public function perfilContraparte(): HasOne
    {
        return $this->hasOne(PerfilContraparte::class, 'entidad_contacto_id');
    }

    public function entidad(): BelongsTo
    {
        return $this->belongsTo(Entidad::class, 'entidad_id')->withTrashed();
    }

    public function descripcionActividad(): string
    {
        $entidad = $this->entidad?->razon_social;

        return $this->nombres.($entidad ? ' de '.$entidad : '');
    }

    /** Un contacto no se restaura si su entidad sigue en la Papelera. */
    public function validarRestauracion(): ?string
    {
        if ($this->entidad?->trashed()) {
            return 'Primero restaure la entidad "'.$this->entidad->razon_social.'"; el contacto pertenece a ella.';
        }

        return null;
    }
}
