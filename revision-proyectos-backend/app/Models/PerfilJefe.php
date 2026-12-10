<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Datos del rol jefe. Los temas que domina estan en la tabla jefe_tema.
 * No se elimina: si la persona pierde el rol, el perfil se conserva.
 */
class PerfilJefe extends Model
{
    use RegistraActividad, SerializaFechas;

    protected $table = 'perfiles_jefe';

    protected string $moduloActividad = 'usuarios';
    protected string $tipoActividad = 'el perfil de jefe de';

    protected $fillable = ['user_id', 'area_id', 'cti_vitae_url', 'orcid'];

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }

    public function area(): BelongsTo
    {
        return $this->belongsTo(CatalogoItem::class, 'area_id')->withTrashed();
    }

    public function descripcionActividad(): string
    {
        return $this->usuario?->nombre_completo ?? (string) $this->user_id;
    }
}
