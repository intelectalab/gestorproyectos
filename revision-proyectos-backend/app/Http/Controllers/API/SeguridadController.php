<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Http\Middleware\BloqueoIp;
use App\Models\IntentoAcceso;
use App\Models\IpBloqueada;
use App\Models\PersonalAccessToken;
use App\Models\Rol;
use App\Models\User;
use App\Services\Actividad;
use App\Services\Configuracion;
use App\Services\Notificador;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Administrador de seguridad: politica de contrasenas y sesiones, sesiones abiertas,
 * cuentas bloqueadas, intentos fallidos e IP bloqueadas.
 */
class SeguridadController extends Controller
{
    /** clave => [reglas, nombre para los mensajes] */
    private static function reglas(): array
    {
        return [
            'seguridad.password_longitud' => [['required', 'integer', 'min:8', 'max:64'], 'longitud mínima'],
            'seguridad.password_mayusculas' => [['required', 'boolean'], 'exigir mayúsculas'],
            'seguridad.password_numeros' => [['required', 'boolean'], 'exigir números'],
            'seguridad.password_simbolos' => [['required', 'boolean'], 'exigir símbolos'],
            'seguridad.password_caducidad_dias' => [['required', 'integer', 'min:0', 'max:365'], 'vigencia de la contraseña'],
            'seguridad.password_historial' => [['required', 'integer', 'min:0', 'max:24'], 'contraseñas que no se pueden repetir'],
            'seguridad.intentos_maximos' => [['required', 'integer', 'min:3', 'max:10'], 'intentos fallidos permitidos'],
            'seguridad.minutos_bloqueo' => [['required', 'integer', 'min:5', 'max:1440'], 'minutos de bloqueo'],
            'seguridad.inactividad_minutos' => [['required', 'integer', 'min:0', 'max:480'], 'minutos de inactividad'],
            'seguridad.ip_intentos_maximos' => [['required', 'integer', 'min:0', 'max:500'], 'intentos fallidos por IP'],
            'seguridad.ip_ventana_minutos' => [['required', 'integer', 'min:1', 'max:1440'], 'minutos en que se cuentan los intentos por IP'],
            'seguridad.ip_minutos_bloqueo' => [['required', 'integer', 'min:5', 'max:10080'], 'minutos de bloqueo de la IP'],
            'seguridad.2fa_roles' => [['present', 'array'], 'perfiles con verificación en dos pasos'],
            'sesion.horas_duracion' => [['required', 'integer', 'min:1', 'max:24'], 'horas de la sesión'],
            'sesion.dias_recordar' => [['required', 'integer', 'min:1', 'max:90'], 'días con "Recordarme"'],
        ];
    }

    public function politica(): JsonResponse
    {
        $valores = [];
        foreach (array_keys(self::reglas()) as $clave) {
            data_set($valores, $clave, Configuracion::valor($clave));
        }
        $valores['seguridad']['2fa_roles'] = array_values((array) ($valores['seguridad']['2fa_roles'] ?? []));

        return response()->json([
            'valores' => $valores,
            'roles' => Rol::where('activo', true)->orderBy('orden')->get()
                ->map(fn ($r) => ['slug' => $r->slug, 'nombre' => $r->nombre_visible])->values(),
        ]);
    }

    public function guardarPolitica(Request $request): JsonResponse
    {
        $reglas = [];
        $nombres = [];
        foreach (self::reglas() as $clave => [$regla, $nombre]) {
            $reglas[$clave] = $regla;
            $nombres[$clave] = $nombre;
        }
        $reglas['seguridad.2fa_roles.*'] = ['string', Rule::exists('roles', 'slug')->where('activo', true)];
        $validado = $request->validate($reglas, [
            'seguridad.2fa_roles.*.exists' => 'Uno de los perfiles elegidos para la verificación en dos pasos no existe o está desactivado.',
        ], $nombres);

        $valores = [];
        foreach (array_keys(self::reglas()) as $clave) {
            if (Arr::has($validado, $clave)) {
                $valores[$clave] = data_get($validado, $clave);
            }
        }
        $valores['seguridad.2fa_roles'] = array_values(array_unique($valores['seguridad.2fa_roles'] ?? []));
        // Los booleanos se guardan como 1/0.
        foreach (['password_mayusculas', 'password_numeros', 'password_simbolos'] as $c) {
            $valores['seguridad.'.$c] = (bool) $valores['seguridad.'.$c];
        }

        [$antes, $despues] = Configuracion::guardar($valores, $request->user()->id);
        if ($despues) {
            Actividad::registrar('seguridad', 'politica', 'Editó la política de seguridad ('.count($despues).' dato(s))', null, $antes, $despues);
        }

        return response()->json([
            'message' => $despues ? 'Política de seguridad guardada. Se aplica desde la próxima acción de cada usuario.' : 'No hay cambios que guardar.',
        ]);
    }

    /** Sesiones abiertas (tokens vigentes). */
    public function sesiones(Request $request): JsonResponse
    {
        $actual = $request->user()->currentAccessToken()->id;
        $esSuperadmin = (bool) $request->user()->es_superadmin;
        $q = trim((string) $request->input('q'));

        $sesiones = PersonalAccessToken::query()
            ->where('tokenable_type', User::class)
            ->where(fn ($w) => $w->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->when(! $esSuperadmin, fn ($w) => $w->whereNotIn('tokenable_id', User::where('es_superadmin', true)->select('id'))
                // Tampoco las sesiones de soporte que abrio un superadministrador.
                ->where(fn ($s) => $s->whereNull('impersonado_por')->orWhereNotIn('impersonado_por', User::where('es_superadmin', true)->select('id'))))
            ->when($q !== '', fn ($w) => $w->where(fn ($x) => $x->where('ip', 'like', "%{$q}%")
                ->orWhereIn('tokenable_id', User::where(fn ($u) => $u->where('username', 'like', "%{$q}%")
                    ->orWhereRaw("CONCAT(nombres, ' ', apellidos) LIKE ?", ["%{$q}%"]))->select('id'))))
            ->orderByDesc('last_used_at')->orderByDesc('id')
            ->limit(300)->get();

        $usuarios = User::withTrashed()->whereIn('id', $sesiones->pluck('tokenable_id')->merge($sesiones->pluck('impersonado_por'))->filter()->unique())
            ->get(['id', 'nombres', 'apellidos', 'username'])->keyBy('id');
        $roles = Rol::whereIn('id', $sesiones->pluck('rol_id')->filter()->unique())->get()->keyBy('id');

        return response()->json([
            'data' => $sesiones->map(fn (PersonalAccessToken $t) => [
                'id' => $t->id,
                'usuario' => $usuarios->get($t->tokenable_id)?->nombre_completo,
                'username' => $usuarios->get($t->tokenable_id)?->username,
                'rol' => $roles->get($t->rol_id)?->nombre_visible,
                'ip' => $t->ip,
                'navegador' => self::navegador($t->user_agent),
                'user_agent' => $t->user_agent,
                'inicio' => $t->created_at?->format('Y-m-d H:i:s'),
                'ultimo_uso' => $t->last_used_at?->format('Y-m-d H:i:s'),
                'expira' => $t->expires_at?->format('Y-m-d H:i:s'),
                'recordar' => (bool) $t->recordar,
                'soporte_por' => $t->impersonado_por ? $usuarios->get($t->impersonado_por)?->nombre_completo : null,
                'es_actual' => $t->id === $actual,
            ])->values(),
        ]);
    }

    public function cerrarSesion(Request $request, int $id): JsonResponse
    {
        $token = PersonalAccessToken::where('tokenable_type', User::class)->findOrFail($id);
        $this->protegerSuperadmin($request->user(), User::withTrashed()->find($token->tokenable_id));
        if ($token->id === $request->user()->currentAccessToken()->id) {
            abort(422, 'Esta es su sesión actual. Para salir use "Cerrar sesión" del menú de usuario.');
        }
        $usuario = User::withTrashed()->find($token->tokenable_id);
        $token->delete();
        Cache::forget('sesion.actividad.'.$id);

        Actividad::registrar('seguridad', 'cerrar_sesion', 'Cerró una sesión de '.($usuario?->nombre_completo ?? 'un usuario').' (IP '.($token->ip ?? 'desconocida').')', $usuario);
        if ($usuario && $usuario->id !== $request->user()->id) {
            Notificador::enviar($usuario->id, 'seguridad_cuenta', 'Un administrador cerró una de sus sesiones',
                'Sesión iniciada desde la IP '.($token->ip ?? 'desconocida').'. Si no reconoce esa sesión, cambie su contraseña.', '/mi-perfil');
        }

        return response()->json(['message' => 'Sesión cerrada. La persona deberá iniciar sesión nuevamente en ese dispositivo.']);
    }

    /** Cuentas bloqueadas por intentos fallidos. */
    public function bloqueos(Request $request): JsonResponse
    {
        $esSuperadmin = (bool) $request->user()->es_superadmin;
        $cuentas = User::where('bloqueado_hasta', '>', now())
            ->when(! $esSuperadmin, fn ($q) => $q->where('es_superadmin', false))
            ->orderBy('bloqueado_hasta')
            ->get(['id', 'nombres', 'apellidos', 'username', 'email', 'bloqueado_hasta']);

        return response()->json([
            'data' => $cuentas->map(fn (User $u) => [
                'id' => $u->id,
                'nombre' => $u->nombre_completo,
                'username' => $u->username,
                'email' => $u->email,
                'bloqueado_hasta' => $u->bloqueado_hasta?->format('Y-m-d H:i:s'),
                'ultimo_intento' => IntentoAcceso::where('user_id', $u->id)->where('exitoso', false)->latest('id')->value('ip'),
            ])->values(),
        ]);
    }

    public function desbloquearCuenta(Request $request, User $usuario): JsonResponse
    {
        $this->protegerSuperadmin($request->user(), $usuario);
        if (! $usuario->estaBloqueado()) {
            abort(422, 'La cuenta ya no está bloqueada.');
        }
        $usuario->forceFill(['intentos_fallidos' => 0, 'bloqueado_hasta' => null])->saveQuietly();
        Actividad::registrar('seguridad', 'desbloquear', 'Desbloqueó la cuenta de '.$usuario->nombre_completo, $usuario);
        Notificador::enviar($usuario->id, 'seguridad_cuenta', 'Su cuenta fue desbloqueada', 'Ya puede iniciar sesión.');

        return response()->json(['message' => 'Cuenta desbloqueada.']);
    }

    /** Intentos fallidos de los ultimos 7 dias agrupados por IP, y la lista reciente. */
    public function intentos(Request $request): JsonResponse
    {
        $desde = now()->subDays(7);
        $bloqueadas = $this->ipsBloqueadasVigentes();

        // Los ingresos de un superadministrador solo los ve otro superadministrador.
        $sinSuperadmin = fn ($q) => $request->user()->es_superadmin ? $q
            : $q->where(fn ($w) => $w->whereNull('user_id')->orWhereNotIn('user_id', User::withTrashed()->where('es_superadmin', true)->select('id')));
        $porIp = IntentoAcceso::where('exitoso', false)->where('created_at', '>=', $desde)->tap($sinSuperadmin)
            ->select('ip', DB::raw('COUNT(*) as total'), DB::raw('COUNT(DISTINCT usuario) as usuarios'), DB::raw('MAX(created_at) as ultimo'))
            ->groupBy('ip')->orderByDesc('total')->limit(50)->get()
            ->map(fn ($f) => [
                'ip' => $f->ip,
                'total' => (int) $f->total,
                'usuarios' => (int) $f->usuarios,
                'ultimo' => $f->ultimo,
                'bloqueada' => in_array(BloqueoIp::normalizar((string) $f->ip), $bloqueadas, true),
                'es_mia' => BloqueoIp::normalizar((string) $f->ip) === BloqueoIp::normalizar((string) $request->ip()),
            ]);

        $porPagina = min(max((int) $request->input('por_pagina', 20), 5), 100);
        $recientes = IntentoAcceso::query()->tap($sinSuperadmin)
            ->when($request->input('resultado') === 'fallidos', fn ($q) => $q->where('exitoso', false))
            ->when($request->input('resultado') === 'exitosos', fn ($q) => $q->where('exitoso', true))
            ->when($request->filled('ip'), fn ($q) => $q->where('ip', $request->input('ip')))
            ->when($request->filled('q'), fn ($q) => $q->where('usuario', 'like', '%'.trim($request->input('q')).'%'))
            ->orderByDesc('id')->paginate($porPagina);
        $recientes->getCollection()->transform(fn (IntentoAcceso $i) => [
            'id' => $i->id,
            'fecha' => $i->created_at?->format('Y-m-d H:i:s'),
            'usuario' => $i->usuario,
            'ip' => $i->ip,
            'navegador' => self::navegador($i->user_agent),
            'exitoso' => $i->exitoso,
            'motivo' => $i->motivo,
        ]);

        return response()->json(['por_ip' => $porIp, 'recientes' => $recientes]);
    }

    public function ips(Request $request): JsonResponse
    {
        $lista = IpBloqueada::withTrashed()->with('creador:id,nombres,apellidos')
            ->when(! $request->boolean('historial'), fn ($q) => $q->whereNull('deleted_at'))
            ->orderByRaw('deleted_at IS NULL DESC')->orderByDesc('id')->limit(200)->get();
        $quitadoPor = User::withTrashed()->whereIn('id', $lista->pluck('deleted_by')->filter()->unique())->get()->keyBy('id');

        return response()->json([
            'data' => $lista->map(fn (IpBloqueada $b) => [
                'id' => $b->id,
                'ip' => $b->ip,
                'motivo' => $b->motivo,
                'automatico' => $b->automatico,
                'hasta' => $b->hasta?->format('Y-m-d H:i:s'),
                'vigente' => ! $b->trashed() && (! $b->hasta || $b->hasta->isFuture()),
                'creado' => $b->created_at?->format('Y-m-d H:i:s'),
                'creado_por' => $b->creador?->nombre_completo,
                'quitado' => $b->deleted_at?->format('Y-m-d H:i:s'),
                'quitado_por' => $b->deleted_by ? $quitadoPor->get($b->deleted_by)?->nombre_completo : null,
            ])->values(),
            'mi_ip' => $request->ip(),
        ]);
    }

    public function bloquearIp(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'ip' => ['required', 'ip'],
            'motivo' => ['required', 'string', 'min:5', 'max:300'],
            'hasta' => ['nullable', 'date', 'after:now'],
        ], [
            'ip.ip' => 'Ingrese una IP válida, por ejemplo 190.12.34.56.',
            'hasta.after' => 'La fecha de fin del bloqueo debe ser posterior a este momento.',
        ], ['ip' => 'IP', 'motivo' => 'motivo', 'hasta' => 'fecha de fin']);

        $datos['ip'] = BloqueoIp::normalizar($datos['ip']);
        if ($datos['ip'] === BloqueoIp::normalizar((string) $request->ip())) {
            abort(422, 'No puede bloquear su propia IP: perdería el acceso al sistema.');
        }
        if (in_array($datos['ip'], $this->ipsBloqueadasVigentes(), true)) {
            abort(422, 'Esa IP ya está bloqueada.');
        }

        $bloqueo = IpBloqueada::create($datos);
        Cache::forget(BloqueoIp::CLAVE_CACHE);

        return response()->json(['message' => 'IP bloqueada. Ya no podrá acceder al sistema desde esa conexión.', 'id' => $bloqueo->id], 201);
    }

    public function desbloquearIp(IpBloqueada $ip): JsonResponse
    {
        $ip->delete();
        Cache::forget(BloqueoIp::CLAVE_CACHE);

        return response()->json(['message' => 'IP desbloqueada. El bloqueo queda en el historial.']);
    }

    /** Solo un superadministrador actua sobre la cuenta o las sesiones de otro superadministrador. */
    private function protegerSuperadmin(User $actual, ?User $usuario): void
    {
        if ($usuario?->es_superadmin && ! $actual->es_superadmin) {
            abort(404, 'Registro no encontrado.');
        }
    }

    private function ipsBloqueadasVigentes(): array
    {
        return IpBloqueada::where(fn ($q) => $q->whereNull('hasta')->orWhere('hasta', '>', now()))->pluck('ip')
            ->map(fn ($ip) => BloqueoIp::normalizar($ip))->all();
    }

    /** Nombre corto del navegador y sistema a partir del user agent. */
    public static function navegador(?string $agente): ?string
    {
        if (! $agente) {
            return null;
        }
        $navegador = match (true) {
            str_contains($agente, 'Edg/') => 'Edge',
            str_contains($agente, 'OPR/') => 'Opera',
            str_contains($agente, 'Firefox/') => 'Firefox',
            str_contains($agente, 'Chrome/') => 'Chrome',
            str_contains($agente, 'Safari/') => 'Safari',
            default => null,
        };
        $sistema = match (true) {
            str_contains($agente, 'Windows') => 'Windows',
            str_contains($agente, 'Android') => 'Android',
            str_contains($agente, 'iPhone') || str_contains($agente, 'iPad') => 'iOS',
            str_contains($agente, 'Mac OS') => 'macOS',
            str_contains($agente, 'Linux') => 'Linux',
            default => null,
        };

        return ($navegador || $sistema) ? trim(($navegador ?? 'Navegador').' en '.($sistema ?? 'otro sistema')) : mb_substr($agente, 0, 40);
    }
}
