<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Datos del rol contraparte: la entidad a la que representa (solo ve sus proyectos)
 * y el contacto desde el que se le dio acceso. No se elimina: quitar el acceso
 * desactiva la cuenta.
 */
class PerfilContraparte extends Model
{
    use RegistraActividad, SerializaFechas;

    protected $table = 'perfiles_contraparte';

    protected string $moduloActividad = 'usuarios';
    protected string $tipoActividad = 'el perfil de contraparte de';

    protected $fillable = ['user_id', 'entidad_id', 'entidad_contacto_id', 'cargo'];

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }

    public function entidad(): BelongsTo
    {
        return $this->belongsTo(Entidad::class, 'entidad_id')->withTrashed();
    }

    public function contacto(): BelongsTo
    {
        return $this->belongsTo(EntidadContacto::class, 'entidad_contacto_id')->withTrashed();
    }

    public function descripcionActividad(): string
    {
        return $this->usuario?->nombre_completo ?? (string) $this->user_id;
    }
}
