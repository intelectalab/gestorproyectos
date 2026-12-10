<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable, RegistraActividad, SerializaFechas, SoftDeletes;

    protected string $moduloActividad = 'usuarios';
    protected string $tipoActividad = 'el usuario';

    protected $fillable = [
        'tipo_documento',
        'numero_documento',
        'nombres',
        'apellidos',
        'email',
        'username',
        'celular',
        'telefono',
        'password',
        'es_superadmin',
        'estado',
        'debe_cambiar_password',
        'password_cambiado_at',
        'intentos_fallidos',
        'bloqueado_hasta',
        'ultimo_acceso_at',
        'tema',
    ];

    protected $hidden = ['password', 'remember_token', 'dos_factor_secreto', 'dos_factor_codigos'];

    protected $appends = ['nombre_completo'];

    /** Permisos del rol activo, calculados una vez por peticion. */
    private ?array $permisosCache = null;

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'es_superadmin' => 'boolean',
            'debe_cambiar_password' => 'boolean',
            'password_cambiado_at' => 'datetime',
            'politica_aceptada_at' => 'datetime',
            'bloqueado_hasta' => 'datetime',
            'ultimo_acceso_at' => 'datetime',
            'intentos_fallidos' => 'integer',
            'dos_factor_secreto' => 'encrypted',
            'dos_factor_codigos' => 'encrypted:array',
            'dos_factor_activo_at' => 'datetime',
        ];
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Rol::class, 'rol_user', 'user_id', 'rol_id')->withTimestamps()->wherePivotNull('deleted_at');
    }

    public function perfilJefe(): HasOne
    {
        return $this->hasOne(PerfilJefe::class, 'user_id');
    }

    public function perfilConsultor(): HasOne
    {
        return $this->hasOne(PerfilConsultor::class, 'user_id');
    }

    public function perfilContraparte(): HasOne
    {
        return $this->hasOne(PerfilContraparte::class, 'user_id');
    }

    /** Temas que domina (rol jefe). */
    public function temas(): BelongsToMany
    {
        return $this->belongsToMany(CatalogoItem::class, 'jefe_tema', 'user_id', 'tema_id')->withTimestamps()->wherePivotNull('deleted_at')->withTrashed();
    }

    public function tieneRolSlug(string $slug): bool
    {
        return $this->roles->contains('slug', $slug);
    }

    /**
     * Los datos de un superadministrador solo los ve otro superadministrador: para los demas
     * su nombre se muestra como "Sistema" (autor de un cambio, quien elimino, quien subio...).
     */
    public function getNombreCompletoAttribute(): string
    {
        return self::esOcultoParaActual($this->id) ? 'Sistema' : trim($this->nombres.' '.$this->apellidos);
    }

    /** Ids de los superadministradores (una consulta por peticion). */
    private static ?array $idsSuperadmin = null;

    public static function idsSuperadmin(): array
    {
        return self::$idsSuperadmin ??= self::withTrashed()->where('es_superadmin', true)->pluck('id')->all();
    }

    /**
     * true si el usuario es superadministrador y quien consulta es otra persona que no lo es.
     * Sin sesion (login, comandos) no se oculta: el propio superadministrador ve su nombre.
     */
    public static function esOcultoParaActual(?int $id): bool
    {
        $actual = auth()->user();
        if (! $id || ! $actual || $actual->es_superadmin || $actual->id === $id) {
            return false;
        }

        return in_array($id, self::idsSuperadmin(), true);
    }

    /** Listas de personas: un superadministrador solo aparece para otro superadministrador. */
    public function scopeVisiblesPara(Builder $consulta, ?User $usuario): Builder
    {
        return $usuario?->es_superadmin ? $consulta : $consulta->where('es_superadmin', false);
    }

    public function descripcionActividad(): string
    {
        return $this->nombre_completo.' ('.$this->username.')';
    }

    public function estaBloqueado(): bool
    {
        return $this->bloqueado_hasta !== null && $this->bloqueado_hasta->isFuture();
    }

    /** Rol con el que inicio sesion (guardado en el token). */
    public function rolActivoId(): ?int
    {
        $token = $this->currentAccessToken();

        return $token && isset($token->rol_id) ? (int) $token->rol_id : null;
    }

    public function rolActivo(): ?Rol
    {
        $rolId = $this->rolActivoId();

        return $rolId ? $this->roles->firstWhere('id', $rolId) : null;
    }

    /**
     * Permisos por modulo del rol activo: ['usuarios' => ['ver' => true, ...], ...].
     * El superadministrador tiene todos los permisos.
     */
    public function permisos(): array
    {
        if ($this->permisosCache !== null) {
            return $this->permisosCache;
        }

        $modulos = Modulo::where('activo', true)->get(['id', 'slug', 'solo_superadmin']);

        if ($this->es_superadmin) {
            return $this->permisosCache = $modulos->mapWithKeys(fn ($m) => [$m->slug => [
                'ver' => true, 'crear' => true, 'editar' => true, 'eliminar' => true,
            ]])->all();
        }

        $rol = $this->rolActivo();
        if (! $rol) {
            return $this->permisosCache = [];
        }

        $asignados = RolModulo::where('rol_id', $rol->id)->get()->keyBy('modulo_id');

        return $this->permisosCache = $modulos
            ->filter(fn ($m) => ! $m->solo_superadmin
                && (! in_array($m->slug, Modulo::SOLO_ADMINISTRADOR, true) || $rol->slug === 'administrador')
                && isset($asignados[$m->id]) && $asignados[$m->id]->puede_ver)
            ->mapWithKeys(fn ($m) => [$m->slug => [
                'ver' => (bool) $asignados[$m->id]->puede_ver,
                'crear' => (bool) $asignados[$m->id]->puede_crear,
                'editar' => (bool) $asignados[$m->id]->puede_editar,
                'eliminar' => (bool) $asignados[$m->id]->puede_eliminar,
            ]])
            ->all();
    }

    public function puede(string $modulo, string $accion = 'ver'): bool
    {
        return (bool) ($this->permisos()[$modulo][$accion] ?? false);
    }
}
