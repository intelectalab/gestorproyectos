<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Etiqueta;
use App\Models\GrupoModulo;
use App\Models\Modulo;
use App\Models\Rol;
use App\Models\RolModulo;
use App\Services\Actividad;
use App\Services\Etiquetas;
use App\Traits\ValidaUnicidad;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class RolController extends Controller
{
    use ValidaUnicidad;

    /** Iconos que se pueden elegir para un rol (lucide-react). */
    public const ICONOS = ['ShieldCheck', 'ClipboardCheck', 'Briefcase', 'UserCog', 'Users', 'GraduationCap', 'Building2', 'Eye', 'Handshake'];

    public function index(): JsonResponse
    {
        $roles = Rol::withCount($this->conteoUsuarios())->orderBy('orden')->orderBy('id')->get()
            ->map(fn (Rol $r) => $this->formato($r));

        return response()->json(['roles' => $roles, 'iconos' => self::ICONOS]);
    }

    public function store(Request $request): JsonResponse
    {
        $datos = $this->validar($request);
        $slug = Str::slug($datos['nombre'], '_');

        $this->validarUnicos(Rol::class, [
            'nombre' => ['condiciones' => ['slug' => $slug], 'nombre' => 'nombre'],
        ], 'roles', 'un rol', null);
        $this->validarNombreContraSistema($datos['nombre']);

        $rol = Rol::create([
            ...$datos,
            'slug' => $slug,
            'es_sistema' => false,
            'orden' => (int) Rol::max('orden') + 1,
        ]);

        return response()->json([
            'message' => 'Rol creado. Ahora asigne sus permisos en la matriz.',
            'rol' => $this->formato($rol->loadCount($this->conteoUsuarios())),
        ], 201);
    }

    public function update(Request $request, Rol $rol): JsonResponse
    {
        $datos = $this->validar($request);

        if ($rol->slug === 'administrador' && ! $datos['activo']) {
            abort(422, 'El rol administrador no se puede desactivar.');
        }

        if ($rol->es_sistema) {
            // El nombre visible de un rol del sistema vive en su etiqueta.
            $etiqueta = Etiqueta::where('clave', $rol->etiqueta_clave)->first();
            if ($etiqueta && $etiqueta->singular !== $datos['nombre']) {
                $this->validarNombreContraSistema($datos['nombre'], $rol->id);
                $antes = $etiqueta->singular;
                $etiqueta->update(['singular' => $datos['nombre'], 'updated_by' => $request->user()->id]);
                Etiquetas::limpiar();
                Actividad::registrar('etiquetas', 'editar', 'Cambió el nombre del rol "'.$antes.'" a "'.$datos['nombre'].'"', $etiqueta, ['singular' => $antes], ['singular' => $datos['nombre']]);
            }
            unset($datos['nombre']);
        } else {
            $this->validarUnicos(Rol::class, [
                'nombre' => ['condiciones' => ['slug' => Str::slug($datos['nombre'], '_')], 'nombre' => 'nombre'],
            ], 'roles', 'un rol', $rol->id);
            $this->validarNombreContraSistema($datos['nombre'], $rol->id);
        }

        $rol->update($datos);

        return response()->json([
            'message' => 'Rol actualizado correctamente.',
            'rol' => $this->formato($rol->fresh()->loadCount($this->conteoUsuarios())),
        ]);
    }

    public function destroy(Rol $rol): JsonResponse
    {
        if ($rol->es_sistema) {
            abort(422, 'Los roles del sistema no se pueden eliminar. Puede cambiarles el nombre o desactivarlos.');
        }

        $usuarios = $rol->usuarios()->count();
        if ($usuarios > 0) {
            abort(422, "No se puede eliminar el rol porque tiene {$usuarios} usuario(s) asignado(s). Quíteles este perfil primero.");
        }

        $rol->delete();

        return response()->json(['message' => 'El rol se envió a la Papelera.']);
    }

    /** Matriz de permisos del rol agrupada como el menu. */
    public function permisos(Rol $rol): JsonResponse
    {
        $asignados = RolModulo::where('rol_id', $rol->id)->get()->keyBy('modulo_id');

        $grupos = GrupoModulo::where('activo', true)->orderBy('orden')
            ->with(['modulos' => fn ($q) => $q->where('activo', true)->orderBy('orden')])
            ->get()
            ->map(fn ($grupo) => [
                'nombre' => $grupo->nombre,
                'modulos' => $grupo->modulos->map(function ($m) use ($asignados, $rol) {
                    $p = $asignados[$m->id] ?? null;

                    return [
                        'modulo_id' => $m->id,
                        'slug' => $m->slug,
                        'nombre' => $m->nombre_visible,
                        'bloqueado' => $this->moduloNoPermitido($m, $rol),
                        'puede_ver' => (bool) $p?->puede_ver,
                        'puede_crear' => (bool) $p?->puede_crear,
                        'puede_editar' => (bool) $p?->puede_editar,
                        'puede_eliminar' => (bool) $p?->puede_eliminar,
                    ];
                })->values(),
            ]);

        return response()->json(['rol' => $this->formato($rol->loadCount($this->conteoUsuarios())), 'grupos' => $grupos]);
    }

    public function guardarPermisos(Request $request, Rol $rol): JsonResponse
    {
        $datos = $request->validate([
            'permisos' => ['required', 'array'],
            'permisos.*.modulo_id' => ['required', 'integer', Rule::exists('modulos', 'id')->whereNull('deleted_at')],
            'permisos.*.puede_ver' => ['required', 'boolean'],
            'permisos.*.puede_crear' => ['required', 'boolean'],
            'permisos.*.puede_editar' => ['required', 'boolean'],
            'permisos.*.puede_eliminar' => ['required', 'boolean'],
        ], [], ['permisos' => 'permisos']);

        $modulos = Modulo::whereIn('id', collect($datos['permisos'])->pluck('modulo_id'))->get()->keyBy('id');

        if ($rol->slug === 'administrador') {
            $roles = collect($datos['permisos'])->first(fn ($p) => $modulos[$p['modulo_id']]->slug === 'roles');
            if (! $roles || ! $roles['puede_ver'] || ! $roles['puede_editar']) {
                abort(422, 'El rol administrador debe conservar los permisos de ver y editar en "Roles y permisos"; de lo contrario nadie podría volver a asignarlos.');
            }
        }

        $antes = $this->resumenPermisos($rol);

        DB::transaction(function () use ($datos, $rol, $modulos) {
            foreach ($datos['permisos'] as $p) {
                $modulo = $modulos[$p['modulo_id']];
                $bloqueado = $this->moduloNoPermitido($modulo, $rol);
                $alguno = $p['puede_crear'] || $p['puede_editar'] || $p['puede_eliminar'];

                RolModulo::updateOrCreate(
                    ['rol_id' => $rol->id, 'modulo_id' => $modulo->id],
                    [
                        // Crear, editar o eliminar implican poder ver el modulo.
                        'puede_ver' => ! $bloqueado && ($p['puede_ver'] || $alguno),
                        'puede_crear' => ! $bloqueado && $p['puede_crear'],
                        'puede_editar' => ! $bloqueado && $p['puede_editar'],
                        'puede_eliminar' => ! $bloqueado && $p['puede_eliminar'],
                    ]
                );
            }
        });

        $despues = $this->resumenPermisos($rol);
        if ($antes !== $despues) {
            Actividad::registrar('roles', 'permisos', 'Cambió los permisos del rol "'.$rol->nombre_visible.'"', $rol,
                array_diff_assoc($antes, $despues), array_diff_assoc($despues, $antes));
        }

        return response()->json(['message' => 'Permisos guardados. Los usuarios con este perfil verán el cambio al recargar la página.']);
    }

    private function validar(Request $request): array
    {
        return $request->validate([
            'nombre' => ['required', 'string', 'min:3', 'max:80'],
            'descripcion' => ['nullable', 'string', 'max:255'],
            'icono' => ['nullable', Rule::in(self::ICONOS)],
            'visible_login' => ['required', 'boolean'],
            'activo' => ['required', 'boolean'],
        ], [
            'icono.in' => 'Seleccione un icono de la lista.',
        ], [
            'visible_login' => 'mostrar en el login',
        ]);
    }

    /** Evita que un rol nuevo se llame igual que el nombre visible de otro rol. */
    private function validarNombreContraSistema(string $nombre, ?int $ignorarId = null): void
    {
        $repetido = Rol::withTrashed()->when($ignorarId, fn ($q) => $q->where('id', '!=', $ignorarId))->get()
            ->first(fn ($r) => Str::lower($r->nombre_visible) === Str::lower(trim($nombre)));

        if ($repetido) {
            $donde = $repetido->trashed() ? ' (está en la Papelera)' : '';
            abort(422, 'Ya existe un rol llamado "'.$repetido->nombre_visible.'"'.$donde.'.');
        }
    }

    private function moduloNoPermitido(Modulo $modulo, Rol $rol): bool
    {
        return $modulo->solo_superadmin
            || (in_array($modulo->slug, Modulo::SOLO_ADMINISTRADOR, true) && $rol->slug !== 'administrador');
    }

    /** ['usuarios' => 'ver, crear', ...] para el historial. */
    private function resumenPermisos(Rol $rol): array
    {
        return RolModulo::where('rol_id', $rol->id)->join('modulos', 'modulos.id', '=', 'rol_modulo.modulo_id')
            ->get(['modulos.slug', 'puede_ver', 'puede_crear', 'puede_editar', 'puede_eliminar'])
            ->mapWithKeys(fn ($p) => [$p->slug => collect(['ver' => $p->puede_ver, 'crear' => $p->puede_crear, 'editar' => $p->puede_editar, 'eliminar' => $p->puede_eliminar])
                ->filter()->keys()->implode(', ') ?: 'sin acceso'])
            ->all();
    }

    private function formato(Rol $rol): array
    {
        return [
            'id' => $rol->id,
            'slug' => $rol->slug,
            'nombre' => $rol->nombre_visible,
            'descripcion' => $rol->descripcion,
            'icono' => $rol->icono,
            'es_sistema' => $rol->es_sistema,
            'visible_login' => $rol->visible_login,
            'activo' => $rol->activo,
            'usuarios_count' => $rol->usuarios_count ?? 0,
        ];
    }

    /** Conteo de usuarios por rol: los superadministradores solo cuentan para otro superadministrador. */
    private function conteoUsuarios(): array
    {
        return ['usuarios' => fn ($q) => auth()->user()?->es_superadmin ? $q : $q->where('es_superadmin', false)];
    }
}
