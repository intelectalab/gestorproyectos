<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\GrupoModulo;
use App\Http\Middleware\BloqueoIp;
use App\Models\IntentoAcceso;
use App\Models\IpBloqueada;
use App\Models\Rol;
use App\Models\User;
use App\Services\Actividad;
use App\Services\Configuracion;
use App\Services\CorreoSistema;
use App\Services\DosFactor;
use App\Services\Etiquetas;
use App\Services\Notificador;
use App\Services\PerfilesUsuario;
use App\Services\PlantillaCorreoService;
use App\Services\PoliticaSeguridad;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Throwable;

class AuthController extends Controller
{
    /** Minutos de validez del enlace para restablecer la contrasena. */
    private const MINUTOS_ENLACE = 60;

    /** Minutos para ingresar el codigo del doble factor despues de la contrasena. */
    private const MINUTOS_DESAFIO = 5;

    public function login(Request $request): JsonResponse
    {
        // Sin eleccion de perfil en el login, el perfil es opcional: se usa el primero del usuario.
        $eligePerfil = (bool) Configuracion::valor('login.mostrar_perfiles', true);
        $datos = $request->validate([
            'rol_id' => [$eligePerfil ? 'required' : 'nullable', 'integer'],
            'usuario' => ['required', 'string', 'max:150'],
            'password' => ['required', 'string', 'max:200'],
            'recordar' => ['nullable', 'boolean'],
        ], [
            'rol_id.required' => 'Seleccione el perfil con el que desea ingresar.',
        ], [
            'usuario' => 'usuario',
            'password' => 'contraseña',
        ]);

        $rol = null;
        if (! empty($datos['rol_id'])) {
            $rol = Rol::where('id', $datos['rol_id'])->where('activo', true)->where('visible_login', true)->first();
            if (! $rol && $eligePerfil) {
                throw ValidationException::withMessages(['rol_id' => 'El perfil seleccionado no está disponible. Actualice la página e intente de nuevo.']);
            }
        }

        $textoUsuario = trim($datos['usuario']);
        $usuario = User::where('username', $textoUsuario)->orWhere('email', $textoUsuario)->first();
        // Sin perfil elegido: el primero (por orden) de los perfiles activos del usuario que se ven en el login.
        if (! $rol && $usuario) {
            $rol = $usuario->roles()->where('roles.activo', true)->where('roles.visible_login', true)->orderBy('roles.orden')->first();
        }

        if (! $usuario) {
            $this->registrarIntento($textoUsuario, null, $rol?->id, false, 'Usuario no existe');
            throw ValidationException::withMessages(['usuario' => 'Usuario o contraseña incorrectos.']);
        }

        if ($usuario->estaBloqueado()) {
            $minutos = max(1, (int) ceil(now()->diffInMinutes($usuario->bloqueado_hasta)));
            $this->registrarIntento($textoUsuario, $usuario->id, $rol?->id, false, 'Cuenta bloqueada');

            return response()->json([
                'message' => "Su cuenta está bloqueada por intentos fallidos. Intente nuevamente en {$minutos} minuto(s) o pida a un administrador que la desbloquee.",
                'codigo' => 'CUENTA_BLOQUEADA',
            ], 423);
        }

        if (! Hash::check($datos['password'], $usuario->password)) {
            return $this->procesarClaveIncorrecta($usuario, $textoUsuario, $rol);
        }

        if ($usuario->estado !== 'activo') {
            $this->registrarIntento($textoUsuario, $usuario->id, $rol?->id, false, 'Cuenta inactiva');

            return response()->json([
                'message' => 'Su cuenta está desactivada. Comuníquese con el administrador.',
                'codigo' => 'CUENTA_INACTIVA',
            ], 403);
        }

        $rolesUsuario = $usuario->roles()->where('roles.activo', true)->get();
        if (! $rol || ! $rolesUsuario->contains('id', $rol->id)) {
            $this->registrarIntento($textoUsuario, $usuario->id, $rol?->id, false, 'Perfil no asignado');
            $disponibles = $rolesUsuario->pluck('nombre_visible')->implode(', ');
            $mensaje = $disponibles && $rol
                ? "Su usuario no tiene el perfil \"{$rol->nombre_visible}\". Seleccione uno de sus perfiles: {$disponibles}."
                : 'Su usuario no tiene perfiles activos asignados. Comuníquese con el administrador.';
            throw ValidationException::withMessages(['rol_id' => $mensaje]);
        }

        $recordar = (bool) ($datos['recordar'] ?? false);

        // Con doble factor activo, la contrasena solo abre el segundo paso. Los intentos
        // fallidos no se reinician aqui: los codigos incorrectos tambien bloquean la cuenta.
        if ($usuario->dos_factor_activo_at) {
            $desafio = Str::random(48);
            Cache::put('dos_factor_desafio:'.$desafio, [
                'user_id' => $usuario->id, 'rol_id' => $rol->id, 'recordar' => $recordar,
                'usuario' => $textoUsuario, 'intentos' => 0,
            ], now()->addMinutes(self::MINUTOS_DESAFIO));

            return response()->json([
                'requiere_2fa' => true,
                'desafio' => $desafio,
                'message' => 'Ingrese el código de 6 dígitos de su aplicación autenticadora.',
            ]);
        }

        return $this->abrirSesion($request, $usuario, $rol, $recordar, $textoUsuario);
    }

    /** Segundo paso del ingreso: codigo de la aplicacion o codigo de recuperacion. */
    public function verificarDosFactor(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'desafio' => ['required', 'string', 'size:48'],
            'codigo' => ['required', 'string', 'max:20'],
        ], ['codigo.required' => 'Ingrese el código de verificación.'], ['codigo' => 'código']);

        $clave = 'dos_factor_desafio:'.$datos['desafio'];
        $desafio = Cache::get($clave);
        if (! $desafio) {
            return response()->json(['message' => 'El tiempo para ingresar el código venció. Vuelva a ingresar su usuario y contraseña.', 'codigo' => 'DESAFIO_VENCIDO'], 422);
        }
        $usuario = User::find($desafio['user_id']);
        $rol = Rol::find($desafio['rol_id']);
        if (! $usuario || ! $rol || $usuario->estado !== 'activo' || ! $usuario->dos_factor_activo_at) {
            Cache::forget($clave);

            return response()->json(['message' => 'No se pudo completar el ingreso. Vuelva a ingresar su usuario y contraseña.', 'codigo' => 'DESAFIO_VENCIDO'], 422);
        }
        if ($usuario->estaBloqueado()) {
            Cache::forget($clave);

            return response()->json([
                'message' => 'Su cuenta está bloqueada por intentos fallidos. Intente más tarde o pida a un administrador que la desbloquee.',
                'codigo' => 'CUENTA_BLOQUEADA',
            ], 423);
        }

        // Contador atomico: peticiones en paralelo no pasan de 5 intentos por desafio.
        $claveIntentos = 'dos_factor_intentos:'.$datos['desafio'];
        Cache::add($claveIntentos, 0, now()->addMinutes(self::MINUTOS_DESAFIO));
        if (Cache::increment($claveIntentos) > 5) {
            Cache::forget($clave);

            return response()->json(['message' => 'Ingresó 5 códigos incorrectos. Vuelva a ingresar su usuario y contraseña.', 'codigo' => 'DESAFIO_VENCIDO'], 422);
        }

        $tipo = DosFactor::verificar($usuario, $datos['codigo']);
        if (! $tipo) {
            // Cuenta como intento fallido de la cuenta (puede bloquearla).
            return $this->procesarClaveIncorrecta($usuario, $desafio['usuario'], $rol, 'codigo', 'Código de verificación incorrecto',
                'El código no es correcto. Revise que la hora de su teléfono sea la correcta y use el código vigente.');
        }

        Cache::forget($clave);
        Cache::forget($claveIntentos);
        if ($tipo === 'recuperacion') {
            Actividad::registrar('seguridad', '2fa', 'Ingresó con un código de recuperación (le quedan '.DosFactor::codigosRestantes($usuario).')', $usuario, null, null, $usuario->id, $rol->id);
            Notificador::enviar($usuario->id, 'seguridad_cuenta', 'Se usó un código de recuperación',
                'Le quedan '.DosFactor::codigosRestantes($usuario).' códigos. Si no fue usted, cambie su contraseña y avise al administrador.', '/mi-perfil');
        }

        return $this->abrirSesion($request, $usuario, $rol, $desafio['recordar'], $desafio['usuario'], $tipo === 'recuperacion');
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json($this->datosSesion($request->user()));
    }

    public function logout(Request $request): JsonResponse
    {
        $usuario = $request->user();
        Actividad::registrar('seguridad', 'logout', 'Cerró sesión', $usuario);
        // El token es la sesion: al cerrar sesion deja de ser valido.
        $usuario->currentAccessToken()?->delete();

        return response()->json(['message' => 'Sesión cerrada correctamente.']);
    }

    /** Cierra la sesion de soporte; el frontend vuelve al token del administrador que guardo. */
    public function salirSoporte(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $token = $usuario->currentAccessToken();
        if (! $token?->impersonado_por) {
            abort(422, 'No está en una sesión de soporte.');
        }
        Actividad::registrar('seguridad', 'soporte_fin', 'Terminó la sesión de soporte en la cuenta de '.$usuario->nombre_completo, $usuario);
        $token->delete();

        return response()->json(['message' => 'Sesión de soporte terminada.']);
    }

    public function cambiarRol(Request $request): JsonResponse
    {
        $datos = $request->validate(['rol_id' => ['required', 'integer']], [], ['rol_id' => 'perfil']);
        $usuario = $request->user();
        $token = $usuario->currentAccessToken();

        $rol = $usuario->roles()->where('roles.id', $datos['rol_id'])->where('roles.activo', true)->first();
        if (! $rol) {
            throw ValidationException::withMessages(['rol_id' => 'No tiene asignado ese perfil o está desactivado.']);
        }
        // En soporte no se puede pasar al perfil de administrador del usuario.
        if ($token->impersonado_por && $rol->slug === 'administrador') {
            throw ValidationException::withMessages(['rol_id' => 'En una sesión de soporte no se puede usar el perfil de administrador.']);
        }

        $token->forceFill(['rol_id' => $rol->id])->save();
        Actividad::registrar('seguridad', 'cambiar_perfil', 'Cambió al perfil "'.$rol->nombre_visible.'"', $usuario, null, null, null, $rol->id);

        return response()->json([
            'message' => 'Ahora está trabajando con el perfil "'.$rol->nombre_visible.'".',
            'sesion' => $this->datosSesion($usuario->fresh()->withAccessToken($token)),
        ]);
    }

    public function cambiarPassword(Request $request): JsonResponse
    {
        $usuario = $request->user();

        $datos = $request->validate([
            'password_actual' => ['required', 'string'],
            'password' => ['required', 'string', 'confirmed', 'different:password_actual', PoliticaSeguridad::reglaPassword()],
        ], [
            'password.different' => 'La nueva contraseña debe ser distinta de la actual.',
        ], [
            'password_actual' => 'contraseña actual',
            'password' => 'nueva contraseña',
        ]);

        if (! Hash::check($datos['password_actual'], $usuario->password)) {
            throw ValidationException::withMessages(['password_actual' => 'La contraseña actual no es correcta.']);
        }
        PoliticaSeguridad::validarHistorial($usuario, $datos['password']);
        PoliticaSeguridad::cambiar($usuario, $datos['password']);

        // Cierra las demas sesiones abiertas de esta cuenta.
        $usuario->tokens()->where('id', '!=', $usuario->currentAccessToken()->id)->delete();

        Actividad::registrar('seguridad', 'cambiar_password', 'Cambió su contraseña', $usuario);

        return response()->json([
            'message' => 'Su contraseña se cambió correctamente.',
            'sesion' => $this->datosSesion($usuario),
        ]);
    }

    /** Pide un enlace para restablecer la contrasena. La respuesta es la misma exista o no la cuenta. */
    public function recuperar(Request $request): JsonResponse
    {
        $datos = $request->validate(['usuario' => ['required', 'string', 'max:150']], [], ['usuario' => 'usuario o correo']);
        $texto = trim($datos['usuario']);
        $usuario = User::where('estado', 'activo')->where(fn ($q) => $q->where('username', $texto)->orWhere('email', $texto))->first();

        if ($usuario?->email) {
            $token = Str::random(64);
            DB::table('password_reset_tokens')->updateOrInsert(['email' => $usuario->email], ['token' => Hash::make($token), 'created_at' => now()]);
            $enlace = rtrim((string) config('app.frontend_url'), '/').'/restablecer?token='.$token.'&email='.urlencode($usuario->email);
            try {
                CorreoSistema::aplicar();
                $res = PlantillaCorreoService::renderizar('recuperar_password', [
                    '{nombres}' => $usuario->nombres,
                    '{apellidos}' => $usuario->apellidos,
                    '{usuario}' => $usuario->username,
                    '{enlace}' => $enlace,
                    '{minutos}' => (string) self::MINUTOS_ENLACE,
                ]);
                Mail::html($res['html'], fn ($m) => $m->to($usuario->email, $usuario->nombre_completo)->subject($res['asunto']));
            } catch (Throwable $e) {
                Log::warning('No se pudo enviar el correo de recuperación al usuario '.$usuario->id.': '.$e->getMessage());
            }
            Actividad::registrar('seguridad', 'recuperar', 'Pidió restablecer su contraseña', $usuario, null, null, $usuario->id);
        }

        return response()->json(['message' => 'Si los datos corresponden a una cuenta activa con correo, le enviamos un enlace para crear una nueva contraseña. Revise también su carpeta de correo no deseado.']);
    }

    public function restablecer(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'email' => ['required', 'email'],
            'token' => ['required', 'string', 'max:100'],
            'password' => ['required', 'string', 'confirmed', PoliticaSeguridad::reglaPassword()],
        ], [], ['password' => 'nueva contraseña']);

        $fila = DB::table('password_reset_tokens')->where('email', $datos['email'])->first();
        $usuario = User::where('email', $datos['email'])->where('estado', 'activo')->first();
        $vigente = $fila && $usuario && Hash::check($datos['token'], $fila->token)
            && Carbon::parse($fila->created_at)->addMinutes(self::MINUTOS_ENLACE)->isFuture();
        if (! $vigente) {
            abort(422, 'El enlace no es válido o ya venció. Pida uno nuevo desde "¿Olvidó su contraseña?".');
        }

        PoliticaSeguridad::validarHistorial($usuario, $datos['password']);
        PoliticaSeguridad::cambiar($usuario, $datos['password']);
        $usuario->forceFill(['intentos_fallidos' => 0, 'bloqueado_hasta' => null])->saveQuietly();
        DB::table('password_reset_tokens')->where('email', $datos['email'])->delete();
        // Por seguridad se cierran todas las sesiones abiertas.
        $usuario->tokens()->delete();

        Actividad::registrar('seguridad', 'restablecer', 'Restableció su contraseña con el enlace enviado a su correo', $usuario, null, null, $usuario->id);
        Notificador::enviar($usuario->id, 'seguridad_cuenta', 'Se cambió la contraseña de su cuenta',
            'Se usó el enlace enviado a su correo. Si no fue usted, comuníquese de inmediato con el administrador.');

        return response()->json(['message' => 'Su contraseña se cambió. Ya puede iniciar sesión.']);
    }

    public function tema(Request $request): JsonResponse
    {
        $datos = $request->validate(['tema' => ['required', 'in:claro,oscuro']], [
            'tema.in' => 'El tema debe ser claro u oscuro.',
        ]);

        $request->user()->forceFill(['tema' => $datos['tema']])->saveQuietly();

        return response()->json(['message' => 'Preferencia de tema guardada.', 'tema' => $datos['tema']]);
    }

    /** Politica de contrasenas vigente (se configura en el Administrador de seguridad). */
    public static function reglaPassword(): Password
    {
        return PoliticaSeguridad::reglaPassword();
    }

    /** Crea el token de la sesion (despues de la contrasena y, si aplica, del doble factor). */
    private function abrirSesion(Request $request, User $usuario, Rol $rol, bool $recordar, string $textoUsuario, bool $usoRecuperacion = false): JsonResponse
    {
        $usuario->forceFill(['ultimo_acceso_at' => now(), 'intentos_fallidos' => 0, 'bloqueado_hasta' => null])->saveQuietly();
        $expira = $recordar
            ? now()->addDays((int) Configuracion::valor('sesion.dias_recordar', 30))
            : now()->addHours((int) Configuracion::valor('sesion.horas_duracion', 12));

        $nuevoToken = $usuario->createToken('web', ['*'], $expira);
        $nuevoToken->accessToken->forceFill([
            'rol_id' => $rol->id,
            'ip' => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
            'recordar' => $recordar,
        ])->save();
        $usuario->withAccessToken($nuevoToken->accessToken);

        $this->registrarIntento($textoUsuario, $usuario->id, $rol->id, true, null);
        $detalle = $usuario->dos_factor_activo_at ? ' (con verificación en dos pasos)' : '';
        Actividad::registrar('seguridad', 'login', 'Inició sesión con el perfil "'.$rol->nombre_visible.'"'.$detalle, $usuario, null, null, $usuario->id, $rol->id);

        return response()->json([
            'token' => $nuevoToken->plainTextToken,
            'expira_at' => $expira->format('Y-m-d H:i:s'),
            'sesion' => $this->datosSesion($usuario),
            'aviso' => $usoRecuperacion
                ? 'Usó un código de recuperación. Le quedan '.DosFactor::codigosRestantes($usuario).'. Puede generar códigos nuevos en Mi perfil.'
                : null,
        ]);
    }

    /** Suma un intento fallido (contrasena o codigo de verificacion) y bloquea la cuenta al llegar al maximo. */
    private function procesarClaveIncorrecta(User $usuario, string $textoUsuario, ?Rol $rol, string $campo = 'usuario',
        string $motivo = 'Contraseña incorrecta', string $mensaje = 'Usuario o contraseña incorrectos.'): JsonResponse
    {
        $maximo = (int) Configuracion::valor('seguridad.intentos_maximos', 5);
        $minutosBloqueo = (int) Configuracion::valor('seguridad.minutos_bloqueo', 30);
        $intentos = $usuario->intentos_fallidos + 1;

        if ($intentos >= $maximo) {
            $usuario->forceFill(['intentos_fallidos' => 0, 'bloqueado_hasta' => now()->addMinutes($minutosBloqueo)])->saveQuietly();
            $this->registrarIntento($textoUsuario, $usuario->id, $rol?->id, false, $motivo.': cuenta bloqueada');
            Actividad::registrar('seguridad', 'bloqueo', "Cuenta bloqueada por {$maximo} intentos fallidos", $usuario, null, null, $usuario->id, $rol?->id);
            // El bloqueo de un superadministrador solo lo ven los otros superadministradores.
            $avisar = $usuario->es_superadmin ? User::where('es_superadmin', true)->where('estado', 'activo')->pluck('id') : Notificador::administradores();
            Notificador::enviar($avisar->reject(fn ($id) => $id === $usuario->id), 'cuenta_bloqueada',
                'Cuenta bloqueada: '.$usuario->nombre_completo, "{$maximo} intentos fallidos. Se desbloquea sola en {$minutosBloqueo} minutos o desde Seguridad.", '/seguridad?pestana=bloqueos');

            return response()->json([
                'message' => "Superó el número de intentos permitidos. Su cuenta quedó bloqueada por {$minutosBloqueo} minutos.",
                'codigo' => 'CUENTA_BLOQUEADA',
            ], 423);
        }

        $usuario->forceFill(['intentos_fallidos' => $intentos])->saveQuietly();
        $this->registrarIntento($textoUsuario, $usuario->id, $rol?->id, false, $motivo);

        $restantes = $maximo - $intentos;
        if ($restantes <= 2) {
            $mensaje .= " Le queda(n) {$restantes} intento(s) antes de que la cuenta se bloquee.";
        }

        throw ValidationException::withMessages([$campo => $mensaje]);
    }

    private function registrarIntento(string $usuario, ?int $userId, ?int $rolId, bool $exitoso, ?string $motivo): void
    {
        IntentoAcceso::create([
            'usuario' => mb_substr($usuario, 0, 150),
            'user_id' => $userId,
            'rol_id' => $rolId,
            'ip' => request()->ip(),
            'user_agent' => substr((string) request()->userAgent(), 0, 255),
            'exitoso' => $exitoso,
            'motivo' => $motivo,
            'created_at' => now(),
        ]);

        if (! $exitoso) {
            $this->bloquearIpPorIntentos();
        }
    }

    /**
     * Bloqueo automatico de la IP: si acumula N intentos fallidos en la ventana configurada,
     * queda bloqueada unos minutos (0 intentos = desactivado). Se avisa a los administradores.
     */
    private function bloquearIpPorIntentos(): void
    {
        $maximo = (int) Configuracion::valor('seguridad.ip_intentos_maximos', 20);
        $ip = BloqueoIp::normalizar((string) request()->ip());
        if ($maximo <= 0 || $ip === '') {
            return;
        }
        $ventana = max(1, (int) Configuracion::valor('seguridad.ip_ventana_minutos', 15));
        $minutos = max(5, (int) Configuracion::valor('seguridad.ip_minutos_bloqueo', 60));

        $fallidos = IntentoAcceso::where('ip', request()->ip())->where('exitoso', false)
            ->where('created_at', '>=', now()->subMinutes($ventana))->count();
        if ($fallidos < $maximo) {
            return;
        }
        $vigente = IpBloqueada::where('ip', $ip)->where(fn ($q) => $q->whereNull('hasta')->orWhere('hasta', '>', now()))->exists();
        if ($vigente) {
            return;
        }

        $bloqueo = IpBloqueada::create([
            'ip' => $ip,
            'motivo' => "Bloqueo automático: {$fallidos} intentos fallidos en {$ventana} minutos",
            'hasta' => now()->addMinutes($minutos),
            'automatico' => true,
        ]);
        Cache::forget(BloqueoIp::CLAVE_CACHE);
        Actividad::registrar('seguridad', 'bloqueo_ip', "Bloqueó automáticamente la IP {$ip} por {$minutos} minutos ({$fallidos} intentos fallidos en {$ventana} minutos)", $bloqueo);
        Notificador::enviar(Notificador::administradores(), 'ip_bloqueada', 'IP bloqueada automáticamente: '.$ip,
            "{$fallidos} intentos fallidos en {$ventana} minutos. Se desbloquea sola en {$minutos} minutos o desde Seguridad.", '/seguridad?pestana=ips');
    }

    /** Usuario, rol activo, roles disponibles, permisos, menu lateral y estado de seguridad. */
    private function datosSesion(User $usuario): array
    {
        $usuario->load('roles');
        $rolActivo = $usuario->rolActivo();
        $permisos = $usuario->permisos();
        $token = $usuario->currentAccessToken();
        $soporte = $token?->impersonado_por ? $token : null;
        $vencida = ! $usuario->debe_cambiar_password && PoliticaSeguridad::passwordVencida($usuario);

        $menu = GrupoModulo::where('activo', true)->orderBy('orden')
            ->with(['modulos' => fn ($q) => $q->where('activo', true)->orderBy('orden')])
            ->get()
            ->map(fn ($grupo) => [
                'nombre' => $grupo->nombre,
                'icono' => $grupo->icono,
                'modulos' => $grupo->modulos
                    ->filter(fn ($m) => isset($permisos[$m->slug]))
                    ->map(fn ($m) => ['slug' => $m->slug, 'nombre' => $m->nombre_visible, 'ruta' => $m->ruta, 'icono' => $m->icono])
                    ->values(),
            ])
            ->filter(fn ($grupo) => $grupo['modulos']->isNotEmpty())
            ->values();

        $requiere2fa = PoliticaSeguridad::requiere2fa($rolActivo?->slug);

        $esSuper = (bool) $usuario->es_superadmin;
        $esRolAdmin = $rolActivo?->slug === 'administrador';

        $rolActivoData = null;
        if ($rolActivo) {
            $rolActivoData = [
                'id' => $rolActivo->id,
                'slug' => $rolActivo->slug,
                'nombre' => ($esSuper && $esRolAdmin) ? 'Super Administrador' : $rolActivo->nombre_visible,
                'icono' => ($esSuper && $esRolAdmin) ? 'Crown' : $rolActivo->icono,
            ];
        }

        $rolesData = $usuario->roles->where('activo', true)->sortBy('orden')
            ->reject(fn ($r) => $soporte && $r->slug === 'administrador')
            ->map(fn ($r) => [
                'id' => $r->id,
                'slug' => $r->slug,
                'nombre' => ($esSuper && $r->slug === 'administrador') ? 'Super Administrador' : $r->nombre_visible,
                'icono' => ($esSuper && $r->slug === 'administrador') ? 'Crown' : $r->icono,
            ])
            ->values();

        return [
            'usuario' => [
                'id' => $usuario->id,
                'nombres' => $usuario->nombres,
                'apellidos' => $usuario->apellidos,
                'nombre_completo' => $usuario->nombre_completo,
                'email' => $usuario->email,
                'username' => $usuario->username,
                'es_superadmin' => $usuario->es_superadmin,
                'tema' => $usuario->tema,
                // En soporte no se obliga a cambiar la contrasena del usuario.
                'debe_cambiar_password' => ! $soporte && ($usuario->debe_cambiar_password || $vencida),
                'password_vencida' => ! $soporte && $vencida,
                'ultimo_acceso_at' => $usuario->ultimo_acceso_at?->format('Y-m-d H:i:s'),
                'foto_id' => PerfilesUsuario::fotos([$usuario->id])[$usuario->id] ?? null,
                // Ley 29733: con politica vigente, se pide aceptarla (de nuevo si cambio la version). No en soporte.
                'debe_aceptar_politica' => ! $soporte && Configuracion::valor('institucion.politica_privacidad')
                    && $usuario->politica_version !== (string) Configuracion::valor('institucion.politica_version', '1'),
            ],
            'rol_activo' => $rolActivoData,
            'roles' => $rolesData,
            'permisos' => $permisos,
            'menu' => $menu,
            'etiquetas_version' => Etiquetas::version(),
            'dos_factor' => [
                'activo' => $usuario->dos_factor_activo_at !== null,
                'requerido' => $requiere2fa,
                'codigos_restantes' => DosFactor::codigosRestantes($usuario),
            ],
            'debe_configurar_2fa' => ! $soporte && $requiere2fa && ! $usuario->dos_factor_activo_at,
            'soporte' => $soporte ? [
                // Esta sesion la usa quien da soporte: ve su propio nombre aunque sea superadministrador.
                'por' => ($por = User::withTrashed()->find($soporte->impersonado_por)) ? trim($por->nombres.' '.$por->apellidos) : null,
                'motivo' => $soporte->motivo_soporte,
                'expira_at' => $soporte->expires_at?->format('Y-m-d H:i:s'),
            ] : null,
            'inactividad_minutos' => $token?->recordar ? 0 : PoliticaSeguridad::minutosInactividad(),
            'politica_password' => PoliticaSeguridad::requisitos(),
        ];
    }
}
