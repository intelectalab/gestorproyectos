<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Fila del historial de actividad. Solo insercion: lo unico que cambia despues es si
 * el superadministrador la oculto (oculto_at, oculto_por, oculto_motivo).
 */
class RegistroActividad extends Model
{
    use SerializaFechas;

    protected $table = 'registro_actividades';

    public const UPDATED_AT = null;

    protected $fillable = [
        'user_id',
        'rol_id',
        'impersonado_por',
        'ip',
        'user_agent',
        'modulo',
        'accion',
        'auditable_type',
        'auditable_id',
        'descripcion',
        'valores_anteriores',
        'valores_nuevos',
        'created_at',
        'oculto_at',
        'oculto_por',
        'oculto_motivo',
    ];

    protected function casts(): array
    {
        return [
            'valores_anteriores' => 'array',
            'valores_nuevos' => 'array',
            'created_at' => 'datetime',
            'oculto_at' => 'datetime',
        ];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }

    public function rol(): BelongsTo
    {
        return $this->belongsTo(Rol::class, 'rol_id')->withTrashed();
    }

    /** Administrador real cuando la accion se hizo en una sesion de soporte. */
    public function soporte(): BelongsTo
    {
        return $this->belongsTo(User::class, 'impersonado_por')->withTrashed();
    }

    /** Superadministrador que oculto el registro. */
    public function ocultador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'oculto_por')->withTrashed();
    }

    /**
     * Lo que puede ver una persona: el superadministrador, todo; los demas no ven lo que hizo
     * un superadministrador (tampoco en sesiones de soporte), ni lo registrado sobre su cuenta,
     * ni lo que un superadministrador oculto.
     */
    public function scopeVisiblePara(Builder $consulta, User $usuario): Builder
    {
        if ($usuario->es_superadmin) {
            return $consulta;
        }
        $superadmins = User::withTrashed()->where('es_superadmin', true)->select('id');

        return $consulta
            ->whereNull('oculto_at')
            ->where(fn ($q) => $q->whereNull('user_id')->orWhereNotIn('user_id', $superadmins))
            ->where(fn ($q) => $q->whereNull('impersonado_por')->orWhereNotIn('impersonado_por', $superadmins))
            ->whereNot(fn ($q) => $q->where('auditable_type', User::class)->whereIn('auditable_id', $superadmins));
    }
}
