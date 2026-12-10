<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Catalogo;
use App\Models\EntidadContacto;
use App\Models\PerfilConsultor;
use App\Models\PerfilContraparte;
use App\Models\ProyectoIntegrante;
use App\Models\Rol;
use App\Models\User;
use App\Services\Actividad;
use App\Services\Archivos;
use App\Services\Configuracion;
use App\Services\ConsultaExterna;
use App\Services\DosFactor;
use App\Services\ImportacionUsuarios;
use App\Services\ModulosOpcionales;
use App\Services\Notificador;
use App\Services\PerfilesUsuario;
use App\Services\PlantillaCorreoService;
use App\Services\PoliticaSeguridad;
use App\Services\RelacionLogica;
use App\Traits\ValidaUnicidad;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Maatwebsite\Excel\Facades\Excel;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class UsuarioController extends Controller
{
    use ValidaUnicidad;

    private const TIPOS_DOCUMENTO = ['DNI', 'CE', 'PASAPORTE'];

    /** Datos validados que no son columnas de users. */
    private const NO_COLUMNAS = ['roles', 'password', 'es_superadmin', 'perfil_jefe', 'perfil_consultor', 'perfil_contraparte'];

    public function index(Request $request): JsonResponse
    {
        $porPagina = min(max((int) $request->input('por_pagina', 15), 5), 100);
        $esSuperadmin = (bool) $request->user()->es_superadmin;

        $consulta = User::with(['roles:id,nombre,etiqueta_clave,slug', 'perfilJefe.area', 'temas', 'perfilConsultor.tipoCentro', 'perfilConsultor.area', 'perfilContraparte.entidad', 'perfilContraparte.contacto'])
            ->when(! $esSuperadmin, fn ($q) => $q->where('es_superadmin', false))
            ->when($request->filled('q'), function ($q) use ($request) {
                $texto = '%'.trim($request->input('q')).'%';
                $q->where(fn ($w) => $w->where('nombres', 'like', $texto)
                    ->orWhere('apellidos', 'like', $texto)
                    ->orWhere('username', 'like', $texto)
                    ->orWhere('email', 'like', $texto)
                    ->orWhere('numero_documento', 'like', $texto)
                    ->orWhereHas('perfilConsultor', fn ($p) => $p->where('centro_estudios', 'like', $texto)->orWhere('especialidad', 'like', $texto)));
            })
            ->when($request->filled('rol_id'), fn ($q) => $q->whereHas('roles', fn ($r) => $r->where('roles.id', $request->integer('rol_id'))))
            ->when($request->filled('area_id'), fn ($q) => $q->where(fn ($w) => $w
                ->whereHas('perfilJefe', fn ($p) => $p->where('area_id', $request->integer('area_id')))
                ->orWhereHas('perfilConsultor', fn ($p) => $p->where('area_id', $request->integer('area_id')))))
            ->when($request->filled('tema_id'), fn ($q) => $q->whereHas('temas', fn ($t) => $t->where('catalogo_items.id', $request->integer('tema_id'))))
            ->when($request->input('estado') === 'bloqueado', fn ($q) => $q->where('bloqueado_hasta', '>', now()))
            ->when(in_array($request->input('estado'), ['activo', 'inactivo'], true), fn ($q) => $q->where('estado', $request->input('estado')))
            ->orderBy('apellidos')->orderBy('nombres');

        $pagina = $consulta->paginate($porPagina);
        $pagina->getCollection()->transform(fn (User $u) => $this->formato($u));

        return response()->json($pagina);
    }

    /** Listas para los formularios del modulo. */
    public function opciones(): JsonResponse
    {
        $catalogos = Catalogo::whereIn('codigo', ['areas', 'temas', 'tipos_centro_estudios'])
            ->with(['items' => fn ($q) => $q->where('activo', true)->orderBy('orden')->orderBy('nombre')])
            ->get()
            ->mapWithKeys(fn ($c) => [$c->codigo => $c->items->map(fn ($i) => ['id' => $i->id, 'nombre' => $i->nombre])->values()]);

        return response()->json([
            'roles' => Rol::where('activo', true)->orderBy('orden')->get()
                ->map(fn ($r) => ['id' => $r->id, 'slug' => $r->slug, 'nombre' => $r->nombre_visible])->values(),
            'tipos_documento' => [
                ['valor' => 'DNI', 'nombre' => 'DNI'],
                ['valor' => 'CE', 'nombre' => 'Carné de extranjería'],
                ['valor' => 'PASAPORTE', 'nombre' => 'Pasaporte'],
            ],
            'areas' => $catalogos['areas'] ?? [],
            'temas' => $catalogos['temas'] ?? [],
            'tipos_centro_estudios' => $catalogos['tipos_centro_estudios'] ?? [],
            // Sugerencias para escribir el centro de estudios igual que antes.
            'centros_estudio' => PerfilConsultor::query()->whereNotNull('centro_estudios')->distinct()->orderBy('centro_estudios')->pluck('centro_estudios'),
            'consulta_dni_activa' => (bool) Configuracion::valor('consultas.dni_activa', false),
        ]);
    }

    public function show(Request $request, User $usuario): JsonResponse
    {
        if (! $request->user()->es_superadmin && $usuario->es_superadmin) {
            abort(404, 'Usuario no encontrado.');
        }

        return response()->json($this->formato($usuario->load('roles'), true));
    }

    /** Busca el DNI en RENIEC (si la consulta esta activa) y avisa si ya esta registrado. */
    public function consultarDni(Request $request): JsonResponse
    {
        $dni = (string) $request->input('numero');
        Validator::make(['numero' => $dni], ['numero' => ['required', 'digits:8']], [
            'numero.digits' => 'El DNI debe tener exactamente 8 dígitos.',
        ], ['numero' => 'DNI'])->validate();

        $this->validarUnicos(User::class, [
            'numero_documento' => [
                'condiciones' => ['tipo_documento' => 'DNI', 'numero_documento' => $dni],
                'nombre' => mb_strtolower(etiqueta('campo.numero_documento')),
            ],
        ], 'usuarios', 'un usuario', $request->integer('ignorar_id') ?: null);

        return response()->json([
            'message' => 'Datos obtenidos de RENIEC. Revíselos antes de guardar.',
            'datos' => ConsultaExterna::dni($dni),
        ]);
    }

    public function subirCv(Request $request, User $usuario): JsonResponse
    {
        $this->protegerSuperadmin($request->user(), $usuario);
        ['reglas' => $reglas, 'mensajes' => $mensajes] = PerfilesUsuario::reglasCv();
        $request->validate($reglas, $mensajes, ['cv' => 'currículum']);

        $archivo = Archivos::guardar($request->file('cv'), $usuario, 'cv', 'usuarios/'.$usuario->id.'/cv');

        return response()->json([
            'message' => 'Currículum guardado (versión '.$archivo->version.').',
            'cv' => Archivos::vigente($usuario, 'cv')?->resumen(),
        ]);
    }

    public function descargarCv(User $usuario): BinaryFileResponse
    {
        $cv = Archivos::vigente($usuario, 'cv') ?? abort(404, 'Este usuario no tiene currículum.');

        return Archivos::descargar($cv, PerfilesUsuario::nombreCv($usuario));
    }

    public function quitarCv(Request $request, User $usuario): JsonResponse
    {
        $this->protegerSuperadmin($request->user(), $usuario);
        $cv = Archivos::vigente($usuario, 'cv') ?? abort(404, 'Este usuario no tiene currículum.');
        $cv->delete();

        return response()->json([
            'message' => 'El currículum se envió a la Papelera.',
            'cv' => Archivos::vigente($usuario, 'cv')?->resumen(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $datos = $this->validar($request);
        $this->validarUnicidad($datos);
        PerfilesUsuario::exigirEntidadContraparte(new User(), $datos, $datos['roles']);

        $passwordTemporal = $datos['password'] ?? null ?: self::passwordTemporal();

        $usuario = DB::transaction(function () use ($datos, $passwordTemporal, $request) {
            $usuario = User::create([
                ...collect($datos)->except(self::NO_COLUMNAS)->all(),
                'password' => $passwordTemporal,
                'es_superadmin' => $request->user()->es_superadmin && ($datos['es_superadmin'] ?? false),
                'debe_cambiar_password' => true,
            ]);
            RelacionLogica::sincronizar($usuario->roles(), $datos['roles']);
            Actividad::registrar('usuarios', 'asignar_roles', 'Asignó perfiles al usuario "'.$usuario->descripcionActividad().'"', $usuario, null, [
                'roles' => $usuario->roles()->get()->pluck('nombre_visible')->all(),
            ]);
            PerfilesUsuario::guardar($usuario, $datos);

            return $usuario;
        });

        // Correo de bienvenida con la contrasena temporal, solo si el superadministrador lo activo.
        $porCorreo = $usuario->email && PlantillaCorreoService::activa('bienvenida_usuario')
            && PlantillaCorreoService::enviar(['email' => $usuario->email, 'nombre' => $usuario->nombre_completo], 'bienvenida_usuario', [
                '{nombres}' => $usuario->nombres,
                '{apellidos}' => $usuario->apellidos,
                '{usuario}' => $usuario->username,
                '{password_temporal}' => $passwordTemporal,
                '{enlace_login}' => rtrim((string) config('app.frontend_url'), '/').'/login',
            ]);

        return response()->json([
            'message' => $porCorreo
                ? 'Usuario creado correctamente. Se le envió la contraseña temporal a '.$usuario->email.'; se pedirá cambiarla en el primer ingreso.'
                : 'Usuario creado correctamente. Entregue la contraseña temporal: se pedirá cambiarla en el primer ingreso.',
            'usuario' => $this->formato($usuario->load('roles'), true),
            'password_temporal' => $passwordTemporal,
        ], 201);
    }

    public function update(Request $request, User $usuario): JsonResponse
    {
        $actual = $request->user();
        $this->protegerSuperadmin($actual, $usuario);

        $datos = $this->validar($request, $usuario);
        $this->validarUnicidad($datos, $usuario->id);
        PerfilesUsuario::exigirEntidadContraparte($usuario, $datos, $datos['roles']);

        if ($usuario->id === $actual->id) {
            if ($datos['estado'] !== 'activo') {
                abort(422, 'No puede desactivar su propia cuenta.');
            }
            if (! in_array($actual->rolActivoId(), $datos['roles'], false)) {
                abort(422, 'No puede quitarse el perfil con el que está trabajando ahora.');
            }
        }

        DB::transaction(function () use ($usuario, $datos, $actual) {
            $usuario->fill(collect($datos)->except(self::NO_COLUMNAS)->all());
            if ($actual->es_superadmin && $usuario->id !== $actual->id && array_key_exists('es_superadmin', $datos)) {
                $usuario->es_superadmin = (bool) $datos['es_superadmin'];
            }
            $usuario->save();

            $antes = $usuario->roles()->get()->pluck('nombre_visible')->sort()->values()->all();
            RelacionLogica::sincronizar($usuario->roles(), $datos['roles']);
            $despues = $usuario->roles()->get()->pluck('nombre_visible')->sort()->values()->all();
            if ($antes !== $despues) {
                Actividad::registrar('usuarios', 'asignar_roles', 'Cambió los perfiles del usuario "'.$usuario->descripcionActividad().'"', $usuario, ['roles' => $antes], ['roles' => $despues]);
            }

            if ($usuario->estado !== 'activo') {
                $usuario->tokens()->delete();
            }

            PerfilesUsuario::guardar($usuario, $datos);
        });

        return response()->json([
            'message' => 'Usuario actualizado correctamente.',
            'usuario' => $this->formato($usuario->fresh('roles'), true),
        ]);
    }

    public function destroy(Request $request, User $usuario): JsonResponse
    {
        $actual = $request->user();
        if ($usuario->id === $actual->id) {
            abort(422, 'No puede eliminar su propia cuenta.');
        }
        $this->protegerSuperadmin($actual, $usuario);

        $activos = ProyectoIntegrante::where('user_id', $usuario->id)
            ->whereHas('proyecto', fn ($p) => $p->whereIn('estado', ['borrador', 'en_ejecucion', 'suspendido']))
            ->with('proyecto:id,codigo')->get()->pluck('proyecto.codigo')->unique();
        if ($activos->isNotEmpty()) {
            abort(422, 'No se puede enviar a la Papelera porque participa en '.$activos->count().' proyecto(s) vigente(s): '
                .$activos->implode(', ').'. Retírelo del equipo primero o desactive su cuenta.');
        }

        $usuario->tokens()->delete();
        $usuario->delete();

        return response()->json(['message' => 'El usuario se envió a la Papelera. Puede restaurarlo desde allí.']);
    }

    public function desbloquear(Request $request, User $usuario): JsonResponse
    {
        $this->protegerSuperadmin($request->user(), $usuario);
        $usuario->forceFill(['intentos_fallidos' => 0, 'bloqueado_hasta' => null])->saveQuietly();
        Actividad::registrar('usuarios', 'desbloquear', 'Desbloqueó la cuenta del usuario "'.$usuario->descripcionActividad().'"', $usuario);

        return response()->json([
            'message' => 'La cuenta fue desbloqueada.',
            'usuario' => $this->formato($usuario->load('roles')),
        ]);
    }

    public function restablecerPassword(Request $request, User $usuario): JsonResponse
    {
        $this->protegerSuperadmin($request->user(), $usuario);

        $passwordTemporal = self::passwordTemporal();
        PoliticaSeguridad::cambiar($usuario, $passwordTemporal, true);
        $usuario->forceFill(['intentos_fallidos' => 0, 'bloqueado_hasta' => null])->saveQuietly();
        $usuario->tokens()->delete();

        Actividad::registrar('usuarios', 'restablecer_password', 'Restableció la contraseña del usuario "'.$usuario->descripcionActividad().'"', $usuario);

        return response()->json([
            'message' => 'Contraseña restablecida. Entregue la contraseña temporal al usuario: se le pedirá cambiarla al ingresar.',
            'password_temporal' => $passwordTemporal,
        ]);
    }

    /** Quita el doble factor de un usuario (por ejemplo, si cambio de telefono). */
    public function restablecerDosFactor(Request $request, User $usuario): JsonResponse
    {
        $this->protegerSuperadmin($request->user(), $usuario);
        if (! $usuario->dos_factor_activo_at) {
            abort(422, 'El usuario no tiene activa la verificación en dos pasos.');
        }

        DosFactor::desactivar($usuario);
        $usuario->tokens()->delete();
        Actividad::registrar('usuarios', '2fa_restablecer', 'Restableció la verificación en dos pasos del usuario "'.$usuario->descripcionActividad().'"', $usuario);
        Notificador::enviar($usuario->id, 'seguridad_cuenta', 'Se restableció su verificación en dos pasos',
            'Un administrador la quitó de su cuenta. Vuelva a activarla en Mi perfil con su teléfono.', '/mi-perfil');

        return response()->json(['message' => 'Se quitó la verificación en dos pasos y se cerraron sus sesiones. El usuario podrá activarla de nuevo en Mi perfil.']);
    }

    /**
     * Sesion de soporte: el administrador entra con la cuenta de otro usuario
     * (con un perfil que no sea de administrador) durante una hora como maximo.
     */
    public function ingresarComo(Request $request, User $usuario): JsonResponse
    {
        $admin = $request->user();
        $datos = $request->validate([
            'motivo' => ['required', 'string', 'min:10', 'max:300'],
            'rol_id' => ['required', 'integer'],
        ], [
            'motivo.required' => 'Indique el motivo de la sesión de soporte.',
            'motivo.min' => 'Describa el motivo con al menos 10 caracteres.',
            'rol_id.required' => 'Seleccione el perfil con el que ingresará.',
        ], ['motivo' => 'motivo', 'rol_id' => 'perfil']);

        if ($admin->rolActivo()?->slug !== 'administrador') {
            abort(403, 'Solo un administrador puede ingresar como otro usuario.');
        }
        if ($usuario->id === $admin->id) {
            abort(422, 'No puede ingresar como usted mismo.');
        }
        if ($usuario->es_superadmin) {
            abort(422, 'No se puede ingresar como un superadministrador.');
        }
        if ($usuario->estado !== 'activo') {
            abort(422, 'La cuenta del usuario está desactivada.');
        }
        $rol = $usuario->roles()->where('roles.id', $datos['rol_id'])->where('roles.activo', true)->where('roles.slug', '!=', 'administrador')->first();
        if (! $rol) {
            throw ValidationException::withMessages(['rol_id' => 'El usuario no tiene ese perfil activo, o es un perfil de administrador (no se permite en soporte).']);
        }

        $expira = now()->addHour();
        $nuevo = $usuario->createToken('soporte', ['*'], $expira);
        $nuevo->accessToken->forceFill([
            'rol_id' => $rol->id,
            'ip' => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
            'impersonado_por' => $admin->id,
            'motivo_soporte' => $datos['motivo'],
        ])->save();

        Actividad::registrar('usuarios', 'ingresar_como', 'Ingresó como "'.$usuario->descripcionActividad().'" con el perfil "'.$rol->nombre_visible.'". Motivo: '.$datos['motivo'], $usuario);
        Notificador::enviar($usuario->id, 'sesion_soporte', 'Un administrador ingresó a su cuenta para darle soporte',
            // El texto queda guardado: el nombre de un superadministrador no se escribe.
            ($admin->es_superadmin ? 'El administrador del sistema' : $admin->nombre_completo).' ingresó con su perfil "'.$rol->nombre_visible.'". Motivo: '.$datos['motivo']);

        return response()->json([
            'message' => 'Ingresó como '.$usuario->nombre_completo.'. La sesión de soporte dura como máximo una hora.',
            'token' => $nuevo->plainTextToken,
            'expira_at' => $expira->format('Y-m-d H:i:s'),
        ]);
    }

    /**
     * "Dar acceso" a un contacto de una entidad (modulo contraparte): crea su cuenta con el
     * rol contraparte, ligada a la entidad. Si ya tuvo acceso y se le quito, se reactiva.
     */
    public function darAccesoContraparte(Request $request, EntidadContacto $contacto): JsonResponse
    {
        ModulosOpcionales::exigir('contraparte');
        $rol = Rol::where('slug', 'contraparte')->firstOrFail();
        $perfil = PerfilContraparte::where('entidad_contacto_id', $contacto->id)->with('usuario')->first();

        if ($perfil?->usuario) {
            $usuario = $perfil->usuario;
            if ($usuario->trashed()) {
                abort(422, 'La cuenta de este contacto está en la Papelera: restáurela desde allí.');
            }
            if ($usuario->estado === 'activo' && $usuario->tieneRolSlug('contraparte')) {
                abort(422, 'Este contacto ya tiene acceso con el usuario "'.$usuario->username.'".');
            }
            DB::transaction(function () use ($usuario, $rol) {
                $usuario->update(['estado' => 'activo']);
                RelacionLogica::sincronizar($usuario->roles(), $usuario->roles()->pluck('roles.id')->push($rol->id)->unique()->all());
                Actividad::registrar('usuarios', 'acceso_contraparte', 'Reactivó el acceso de '.mb_strtolower(etiqueta('rol.contraparte')).' de "'.$usuario->descripcionActividad().'"', $usuario);
            });

            return response()->json(['message' => 'Se reactivó el acceso de '.$usuario->nombre_completo.' (usuario "'.$usuario->username.'").', 'usuario' => $this->formato($usuario->fresh('roles'), true)]);
        }

        $request->merge(['roles' => [$rol->id], 'estado' => 'activo', 'es_superadmin' => false]);
        $datos = $this->validar($request);
        $this->validarUnicidad($datos);
        $passwordTemporal = self::passwordTemporal();

        $usuario = DB::transaction(function () use ($datos, $passwordTemporal, $contacto, $rol) {
            $usuario = User::create([
                ...collect($datos)->except(self::NO_COLUMNAS)->all(),
                'password' => $passwordTemporal,
                'es_superadmin' => false,
                'debe_cambiar_password' => true,
            ]);
            RelacionLogica::sincronizar($usuario->roles(), [$rol->id]);
            $usuario->perfilContraparte()->create(['entidad_id' => $contacto->entidad_id, 'entidad_contacto_id' => $contacto->id, 'cargo' => $contacto->cargo]);
            Actividad::registrar('usuarios', 'acceso_contraparte', 'Dio acceso de '.mb_strtolower(etiqueta('rol.contraparte')).' al contacto "'.$contacto->nombres.'" con el usuario "'.$usuario->username.'"', $usuario);

            return $usuario;
        });

        $porCorreo = PlantillaCorreoService::activa('bienvenida_usuario')
            && PlantillaCorreoService::enviar(['email' => $usuario->email, 'nombre' => $usuario->nombre_completo], 'bienvenida_usuario', [
                '{nombres}' => $usuario->nombres,
                '{apellidos}' => $usuario->apellidos,
                '{usuario}' => $usuario->username,
                '{password_temporal}' => $passwordTemporal,
                '{enlace_login}' => rtrim((string) config('app.frontend_url'), '/').'/login',
            ]);

        return response()->json([
            'message' => $porCorreo
                ? 'Acceso creado. Se envió la contraseña temporal a '.$usuario->email.'; se pedirá cambiarla en el primer ingreso.'
                : 'Acceso creado. Entregue la contraseña temporal: se pedirá cambiarla en el primer ingreso.',
            'usuario' => $this->formato($usuario->load('roles'), true),
            'password_temporal' => $porCorreo ? null : $passwordTemporal,
        ], 201);
    }

    /** Quitar acceso: la cuenta se desactiva y se cierran sus sesiones (se conserva su historial). */
    public function quitarAccesoContraparte(EntidadContacto $contacto): JsonResponse
    {
        $usuario = PerfilContraparte::where('entidad_contacto_id', $contacto->id)->first()?->usuario;
        if (! $usuario || $usuario->estado !== 'activo') {
            abort(422, 'Este contacto no tiene acceso activo.');
        }
        $usuario->update(['estado' => 'inactivo']);
        $usuario->tokens()->delete();
        Actividad::registrar('usuarios', 'acceso_contraparte', 'Quitó el acceso de '.mb_strtolower(etiqueta('rol.contraparte')).' de "'.$usuario->descripcionActividad().'"', $usuario);

        return response()->json(['message' => 'Se quitó el acceso de '.$usuario->nombre_completo.'. Su historial de conformidades se conserva.']);
    }

    private function validar(Request $request, ?User $usuario = null): array
    {
        $esDni = $request->input('tipo_documento') === 'DNI';

        return $request->validate([
            ...PerfilesUsuario::reglas(),
            'tipo_documento' => ['required', Rule::in(self::TIPOS_DOCUMENTO)],
            'numero_documento' => $esDni
                ? ['required', 'digits:8']
                : ['required', 'string', 'min:6', 'max:20', 'regex:/^[A-Za-z0-9]+$/'],
            'nombres' => ['required', 'string', 'max:100'],
            'apellidos' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150'],
            'username' => ['required', 'string', 'min:4', 'max:50', 'regex:/^[A-Za-z0-9._-]+$/'],
            'celular' => ['nullable', 'string', 'max:20', 'regex:/^[0-9 +()-]+$/'],
            'telefono' => ['nullable', 'string', 'max:20', 'regex:/^[0-9 +()-]+$/'],
            'estado' => ['required', Rule::in(['activo', 'inactivo'])],
            'es_superadmin' => ['nullable', 'boolean'],
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => ['integer', Rule::exists('roles', 'id')->whereNull('deleted_at')],
            'password' => $usuario ? ['prohibited'] : ['nullable', 'string', AuthController::reglaPassword()],
        ], [
            'roles.required' => 'Asigne al menos un perfil al usuario.',
            'roles.min' => 'Asigne al menos un perfil al usuario.',
            'username.regex' => 'El usuario solo puede tener letras, números, punto, guion y guion bajo, sin espacios.',
            'numero_documento.digits' => 'El DNI debe tener exactamente 8 dígitos.',
            'numero_documento.regex' => 'El número de documento solo puede tener letras y números.',
            'password.prohibited' => 'La contraseña no se cambia desde aquí. Use "Restablecer contraseña".',
            ...PerfilesUsuario::mensajes(),
        ], [
            ...PerfilesUsuario::atributos(),
            'tipo_documento' => mb_strtolower(etiqueta('campo.tipo_documento')),
            'numero_documento' => mb_strtolower(etiqueta('campo.numero_documento')),
            'nombres' => mb_strtolower(etiqueta('campo.nombres')),
            'apellidos' => mb_strtolower(etiqueta('campo.apellidos')),
            'email' => mb_strtolower(etiqueta('campo.email')),
            'username' => mb_strtolower(etiqueta('campo.username')),
            'celular' => mb_strtolower(etiqueta('campo.celular')),
            'telefono' => mb_strtolower(etiqueta('campo.telefono')),
            'password' => 'contraseña',
        ]);
    }

    private function validarUnicidad(array $datos, ?int $ignorarId = null): void
    {
        $this->validarUnicos(User::class, [
            'numero_documento' => [
                'condiciones' => ['tipo_documento' => $datos['tipo_documento'], 'numero_documento' => $datos['numero_documento']],
                'nombre' => mb_strtolower(etiqueta('campo.numero_documento')),
            ],
            'email' => [
                'condiciones' => ['email' => $datos['email']],
                'nombre' => mb_strtolower(etiqueta('campo.email')),
            ],
            'username' => [
                'condiciones' => ['username' => $datos['username']],
                'nombre' => 'nombre de '.mb_strtolower(etiqueta('campo.username')),
            ],
        ], 'usuarios', 'un usuario', $ignorarId);
    }

    /** Solo un superadministrador puede ver o modificar a otro superadministrador. */
    private function protegerSuperadmin(User $actual, User $usuario): void
    {
        if ($usuario->es_superadmin && ! $actual->es_superadmin) {
            abort(404, 'Usuario no encontrado.');
        }
    }

    /** Contrasena temporal que cumple la politica: mayuscula, minuscula, numero y simbolo. */
    public static function passwordTemporal(): string
    {
        $mayusculas = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
        $minusculas = 'abcdefghijkmnpqrstuvwxyz';
        $numeros = '23456789';
        $simbolos = '#$%&*+-.';
        $todos = $mayusculas.$minusculas.$numeros;

        $caracteres = [
            $mayusculas[random_int(0, strlen($mayusculas) - 1)],
            $minusculas[random_int(0, strlen($minusculas) - 1)],
            $numeros[random_int(0, strlen($numeros) - 1)],
            $simbolos[random_int(0, strlen($simbolos) - 1)],
        ];
        $largo = max(12, (int) Configuracion::valor('seguridad.password_longitud', 10) + 2);
        for ($i = 4; $i < $largo; $i++) {
            $caracteres[] = $todos[random_int(0, strlen($todos) - 1)];
        }
        shuffle($caracteres);

        return implode('', $caracteres);
    }

    /** Plantilla de Excel para importar usuarios. */
    public function plantillaImportacion(): BinaryFileResponse
    {
        return Excel::download(ImportacionUsuarios::plantilla(), 'Plantilla de usuarios.xlsx');
    }

    /** Revisa el archivo sin guardar nada: devuelve cada fila con sus errores. */
    public function revisarImportacion(Request $request): JsonResponse
    {
        $this->validarArchivoImportacion($request);

        return response()->json(ImportacionUsuarios::revisar($request->file('archivo')));
    }

    /** Importa solo las filas validas del archivo (se vuelve a revisar en el servidor). */
    public function importar(Request $request): JsonResponse
    {
        $this->validarArchivoImportacion($request);
        $revision = ImportacionUsuarios::revisar($request->file('archivo'));
        $validas = array_values(array_filter($revision['filas'], fn ($f) => ! $f['errores'] && $f['datos']));
        if (! $validas) {
            abort(422, 'El archivo no tiene filas válidas para importar. Revise los errores de cada fila.');
        }
        $creados = ImportacionUsuarios::importar($validas, $request->user());
        $porCorreo = collect($creados)->where('por_correo', true)->count();

        return response()->json([
            'message' => count($creados).' usuario(s) importado(s)'.($revision['con_errores'] ? '; '.$revision['con_errores'].' fila(s) con errores no se importaron' : '')
                .($porCorreo ? '. Se envió la contraseña temporal por correo a '.$porCorreo.'.' : '. Entregue las contraseñas temporales: se mostrarán solo esta vez.'),
            'creados' => $creados,
            'con_errores' => $revision['con_errores'],
        ], 201);
    }

    private function validarArchivoImportacion(Request $request): void
    {
        $request->validate([
            'archivo' => ['bail', 'required', 'file', 'mimes:xlsx,xls', 'max:5120'],
        ], [
            'archivo.required' => 'Seleccione el archivo Excel con los usuarios.',
            'archivo.mimes' => 'El archivo debe ser un Excel (.xlsx o .xls). Use la plantilla.',
            'archivo.max' => 'El archivo no debe pesar más de 5 MB.',
            'archivo.uploaded' => 'El servidor rechazó el archivo: supera el tamaño máximo que acepta ('.Archivos::limiteServidor().').',
        ]);
    }

    /** completo = incluye el CV (detalle); en el listado no se consulta. */
    private function formato(User $usuario, bool $completo = false): array
    {
        return [
            ...PerfilesUsuario::formato($usuario, $completo),
            'id' => $usuario->id,
            'tipo_documento' => $usuario->tipo_documento,
            'numero_documento' => $usuario->numero_documento,
            'nombres' => $usuario->nombres,
            'apellidos' => $usuario->apellidos,
            'nombre_completo' => $usuario->nombre_completo,
            'email' => $usuario->email,
            'username' => $usuario->username,
            'celular' => $usuario->celular,
            'telefono' => $usuario->telefono,
            'estado' => $usuario->estado,
            'es_superadmin' => $usuario->es_superadmin,
            'bloqueado' => $usuario->estaBloqueado(),
            'bloqueado_hasta' => $usuario->bloqueado_hasta?->format('Y-m-d H:i:s'),
            'debe_cambiar_password' => $usuario->debe_cambiar_password,
            'dos_factor_activo' => $usuario->dos_factor_activo_at !== null,
            'ultimo_acceso_at' => $usuario->ultimo_acceso_at?->format('Y-m-d H:i:s'),
            'politica_aceptada_at' => $usuario->politica_aceptada_at?->format('Y-m-d H:i:s'),
            'politica_version' => $usuario->politica_version,
            'roles' => $usuario->roles->map(fn ($r) => ['id' => $r->id, 'slug' => $r->slug, 'nombre' => $r->nombre_visible])->values(),
            'created_at' => $usuario->created_at?->format('Y-m-d H:i:s'),
        ];
    }
}
