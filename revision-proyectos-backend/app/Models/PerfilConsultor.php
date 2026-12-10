<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Datos del rol consultor. No se elimina: si la persona pierde el rol,
 * el perfil se conserva.
 */
class PerfilConsultor extends Model
{
    use RegistraActividad, SerializaFechas;

    protected $table = 'perfiles_consultor';

    protected string $moduloActividad = 'usuarios';
    protected string $tipoActividad = 'el perfil de consultor de';

    protected $fillable = ['user_id', 'tipo_centro_id', 'centro_estudios', 'especialidad', 'area_id', 'cti_vitae_url', 'orcid'];

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }

    public function tipoCentro(): BelongsTo
    {
        return $this->belongsTo(CatalogoItem::class, 'tipo_centro_id')->withTrashed();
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
