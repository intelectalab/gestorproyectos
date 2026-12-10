<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Archivo;
use App\Models\Catalogo;
use App\Models\PerfilConsultor;
use App\Models\User;
use App\Services\Actividad;
use App\Services\Archivos;
use App\Services\Configuracion;
use App\Services\CorreoSistema;
use App\Services\Notificador;
use App\Services\PerfilesUsuario;
use App\Traits\ValidaUnicidad;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;

/**
 * Mi perfil: cada persona ve y actualiza sus propios datos de contacto,
 * los datos de sus roles y su CV. No requiere permiso de modulo.
 * Documento, nombres, usuario y roles solo los cambia un administrador.
 */
class PerfilController extends Controller
{
    use ValidaUnicidad;

    public function show(Request $request): JsonResponse
    {
        return response()->json($this->formato($request->user()));
    }

    /** Listas para el formulario (las mismas que ve el administrador). */
    public function opciones(): JsonResponse
    {
        $catalogos = Catalogo::whereIn('codigo', ['areas', 'temas', 'tipos_centro_estudios'])
            ->with(['items' => fn ($q) => $q->where('activo', true)->orderBy('orden')->orderBy('nombre')])
            ->get()
            ->mapWithKeys(fn ($c) => [$c->codigo => $c->items->map(fn ($i) => ['id' => $i->id, 'nombre' => $i->nombre])->values()]);

        return response()->json([
            'areas' => $catalogos['areas'] ?? [],
            'temas' => $catalogos['temas'] ?? [],
            'tipos_centro_estudios' => $catalogos['tipos_centro_estudios'] ?? [],
            'centros_estudio' => PerfilConsultor::query()->whereNotNull('centro_estudios')->distinct()->orderBy('centro_estudios')->pluck('centro_estudios'),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $telefono = ['nullable', 'string', 'max:20', 'regex:/^[0-9 +()-]+$/'];

        $datos = $request->validate([
            ...PerfilesUsuario::reglas(),
            'email' => ['required', 'email', 'max:150'],
            'celular' => $telefono,
            'telefono' => $telefono,
            'password_actual' => ['nullable', 'string'],
        ], [
            ...PerfilesUsuario::mensajes(),
            'celular.regex' => 'El celular solo puede tener números y + ( ) -.',
            'telefono.regex' => 'El teléfono solo puede tener números y + ( ) -.',
        ], [
            ...PerfilesUsuario::atributos(),
            'email' => mb_strtolower(etiqueta('campo.email')),
            'celular' => mb_strtolower(etiqueta('campo.celular')),
            'telefono' => mb_strtolower(etiqueta('campo.telefono')),
        ]);

        $this->validarUnicos(User::class, [
            'email' => ['condiciones' => ['email' => $datos['email']], 'nombre' => mb_strtolower(etiqueta('campo.email'))],
        ], 'usuarios', 'un usuario', $usuario->id);

        // El correo sirve para recuperar la contrasena: cambiarlo exige la contrasena actual
        // y no se permite en una sesion de soporte.
        $correoAnterior = $usuario->email;
        $cambiaCorreo = mb_strtolower($datos['email']) !== mb_strtolower((string) $correoAnterior);
        if ($cambiaCorreo) {
            if ($usuario->currentAccessToken()?->impersonado_por) {
                throw ValidationException::withMessages(['email' => 'En una sesión de soporte no se puede cambiar el correo del usuario.']);
            }
            if (empty($datos['password_actual'])) {
                throw ValidationException::withMessages(['password_actual' => 'Para cambiar su correo, ingrese su contraseña actual.']);
            }
            if (! Hash::check($datos['password_actual'], $usuario->password)) {
                throw ValidationException::withMessages(['password_actual' => 'La contraseña actual no es correcta.']);
            }
        }

        DB::transaction(function () use ($usuario, $datos) {
            $usuario->update(collect($datos)->only(['email', 'celular', 'telefono'])->all());
            PerfilesUsuario::guardar($usuario, $datos);
        });

        if ($cambiaCorreo) {
            Actividad::registrar('seguridad', 'cambiar_correo', 'Cambió su correo de '.$correoAnterior.' a '.$datos['email'], $usuario);
            Notificador::enviar($usuario->id, 'seguridad_cuenta', 'Se cambió el correo de su cuenta',
                'El nuevo correo es '.$datos['email'].'. Si no fue usted, comuníquese de inmediato con el administrador.', '/mi-perfil');
            // Aviso tambien al correo anterior, por si no fue la persona.
            if ($correoAnterior) {
                try {
                    CorreoSistema::aplicar();
                    Mail::raw('Hola, '.$usuario->nombres.': el correo de su cuenta '.$usuario->username.' se cambió a '.$datos['email']
                        .'. Si no fue usted, comuníquese de inmediato con el administrador del sistema.',
                        fn ($m) => $m->to($correoAnterior)->subject('Se cambió el correo de su cuenta'));
                } catch (Throwable $e) {
                    Log::warning('No se pudo avisar el cambio de correo al usuario '.$usuario->id.': '.$e->getMessage());
                }
            }
        }

        return response()->json([
            'message' => 'Sus datos se guardaron correctamente.',
            'perfil' => $this->formato($usuario->fresh()),
        ]);
    }

    public function subirCv(Request $request): JsonResponse
    {
        ['reglas' => $reglas, 'mensajes' => $mensajes] = PerfilesUsuario::reglasCv();
        $request->validate($reglas, $mensajes, ['cv' => 'currículum']);

        $usuario = $request->user();
        $archivo = Archivos::guardar($request->file('cv'), $usuario, 'cv', 'usuarios/'.$usuario->id.'/cv');

        return response()->json([
            'message' => 'Su currículum se guardó (versión '.$archivo->version.').',
            'cv' => Archivos::vigente($usuario, 'cv')?->resumen(),
        ]);
    }

    public function descargarCv(Request $request): BinaryFileResponse
    {
        $usuario = $request->user();
        $cv = Archivos::vigente($usuario, 'cv') ?? abort(404, 'Aún no ha subido su currículum.');

        return Archivos::descargar($cv, PerfilesUsuario::nombreCv($usuario));
    }

    public function quitarCv(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $cv = Archivos::vigente($usuario, 'cv') ?? abort(404, 'Aún no ha subido su currículum.');
        $cv->delete();

        return response()->json([
            'message' => 'Se quitó su currículum. Un administrador puede recuperarlo desde la Papelera.',
            'cv' => Archivos::vigente($usuario, 'cv')?->resumen(),
        ]);
    }

    public function subirFoto(Request $request): JsonResponse
    {
        ['reglas' => $reglas, 'mensajes' => $mensajes] = PerfilesUsuario::reglasFoto();
        $request->validate($reglas, $mensajes, ['foto' => 'foto']);

        $usuario = $request->user();
        // Solo se conserva una foto vigente: la anterior va a la Papelera.
        Archivo::where('archivable_type', User::class)->where('archivable_id', $usuario->id)->where('categoria', 'foto_perfil')->get()->each->delete();
        Archivos::guardar($request->file('foto'), $usuario, 'foto_perfil', 'usuarios/'.$usuario->id.'/foto');
        Actividad::registrar('usuarios', 'editar', 'Cambió su foto de perfil', $usuario);

        return response()->json([
            'message' => 'Su foto se guardó.',
            'foto_id' => PerfilesUsuario::fotos([$usuario->id])[$usuario->id] ?? null,
        ]);
    }

    public function quitarFoto(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $fotos = Archivo::where('archivable_type', User::class)->where('archivable_id', $usuario->id)->where('categoria', 'foto_perfil')->get();
        if ($fotos->isEmpty()) {
            abort(404, 'No tiene una foto de perfil.');
        }
        $fotos->each->delete();
        Actividad::registrar('usuarios', 'editar', 'Quitó su foto de perfil', $usuario);

        return response()->json(['message' => 'Se quitó su foto.', 'foto_id' => null]);
    }

    /**
     * Foto de perfil de cualquier usuario, para mostrarla en el sistema (nunca en el portal).
     * La del superadministrador solo la ve otro superadministrador.
     */
    public function foto(Request $request, User $usuario): BinaryFileResponse
    {
        $actual = $request->user();
        if ($usuario->es_superadmin && ! $actual->es_superadmin && $actual->id !== $usuario->id) {
            abort(404, 'No hay foto.');
        }
        $foto = Archivos::vigente($usuario, 'foto_perfil') ?? abort(404, 'No hay foto.');
        if (! Storage::disk('local')->exists($foto->ruta)) {
            abort(404, 'No hay foto.');
        }

        return response()->file(Storage::disk('local')->path($foto->ruta), [
            'Content-Type' => $foto->mime ?: 'image/jpeg',
            'Cache-Control' => 'private, max-age=86400',
        ]);
    }

    /** Texto de la politica de privacidad vigente (Ley 29733). */
    public function politica(Request $request): JsonResponse
    {
        $usuario = $request->user();

        return response()->json([
            'texto' => Configuracion::valor('institucion.politica_privacidad'),
            'version' => (string) Configuracion::valor('institucion.politica_version', '1'),
            'aceptada_at' => $usuario->politica_aceptada_at?->format('Y-m-d H:i:s'),
            'aceptada_version' => $usuario->politica_version,
        ]);
    }

    public function aceptarPolitica(Request $request): JsonResponse
    {
        $usuario = $request->user();
        if (! Configuracion::valor('institucion.politica_privacidad')) {
            abort(422, 'No hay una política de privacidad que aceptar.');
        }
        $version = (string) Configuracion::valor('institucion.politica_version', '1');
        $usuario->forceFill(['politica_aceptada_at' => now(), 'politica_version' => $version])->saveQuietly();
        Actividad::registrar('seguridad', 'politica_aceptada', 'Aceptó la política de privacidad (versión '.$version.')', $usuario);

        return response()->json(['message' => 'Gracias. Su aceptación quedó registrada.']);
    }

    private function formato(User $usuario): array
    {
        $usuario->load('roles');

        return [
            'id' => $usuario->id,
            'tipo_documento' => $usuario->tipo_documento,
            'numero_documento' => $usuario->numero_documento,
            'nombres' => $usuario->nombres,
            'apellidos' => $usuario->apellidos,
            'nombre_completo' => $usuario->nombre_completo,
            'username' => $usuario->username,
            'email' => $usuario->email,
            'celular' => $usuario->celular,
            'telefono' => $usuario->telefono,
            'ultimo_acceso_at' => $usuario->ultimo_acceso_at?->format('Y-m-d H:i:s'),
            'password_cambiado_at' => $usuario->password_cambiado_at?->format('Y-m-d H:i:s'),
            'roles' => $usuario->roles->where('activo', true)->map(fn ($r) => ['id' => $r->id, 'slug' => $r->slug, 'nombre' => $r->nombre_visible])->values(),
            'es_jefe' => $usuario->tieneRolSlug('jefe'),
            'es_consultor' => $usuario->tieneRolSlug('consultor'),
            ...PerfilesUsuario::formato($usuario),
        ];
    }
}
