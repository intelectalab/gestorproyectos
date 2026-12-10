<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Services\Actividad;
use App\Services\DosFactor;
use App\Services\Notificador;
use App\Services\PoliticaSeguridad;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * Verificacion en dos pasos de la propia cuenta (Mi perfil).
 * No requiere permiso de modulo; no se usa en una sesion de soporte.
 */
class DosFactorController extends Controller
{
    public function estado(Request $request): JsonResponse
    {
        $usuario = $request->user();

        return response()->json([
            'activo' => $usuario->dos_factor_activo_at !== null,
            'activo_desde' => $usuario->dos_factor_activo_at?->format('Y-m-d H:i:s'),
            'requerido' => PoliticaSeguridad::requiere2fa($usuario->rolActivo()?->slug),
            'codigos_restantes' => DosFactor::codigosRestantes($usuario),
        ]);
    }

    /** Genera la clave y el QR. El doble factor no se activa hasta confirmar un codigo. */
    public function iniciar(Request $request): JsonResponse
    {
        $usuario = $request->user();
        if ($usuario->dos_factor_activo_at) {
            abort(422, 'La verificación en dos pasos ya está activa. Para cambiar de teléfono, desactívela y vuelva a activarla.');
        }

        return response()->json(DosFactor::iniciar($usuario));
    }

    public function confirmar(Request $request): JsonResponse
    {
        $datos = $request->validate(['codigo' => ['required', 'string', 'max:10']], [], ['codigo' => 'código']);
        $usuario = $request->user();
        if ($usuario->dos_factor_activo_at) {
            abort(422, 'La verificación en dos pasos ya está activa.');
        }

        $codigos = DosFactor::confirmar($usuario, $datos['codigo']);
        if ($codigos === null) {
            throw ValidationException::withMessages(['codigo' => 'El código no coincide. Escanee el QR otra vez o revise que la hora de su teléfono sea la correcta. Si pasaron más de 15 minutos, vuelva a empezar.']);
        }

        Actividad::registrar('seguridad', '2fa_activar', 'Activó la verificación en dos pasos', $usuario);
        Notificador::enviar($usuario->id, 'seguridad_cuenta', 'Activó la verificación en dos pasos',
            'Desde ahora se le pedirá un código de su aplicación al iniciar sesión.', '/mi-perfil');

        return response()->json([
            'message' => 'Verificación en dos pasos activada. Guarde los códigos de recuperación en un lugar seguro.',
            'codigos' => $codigos,
        ]);
    }

    public function desactivar(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $this->validarPassword($request);
        if (! $usuario->dos_factor_activo_at) {
            abort(422, 'La verificación en dos pasos no está activa.');
        }
        if (PoliticaSeguridad::requiere2fa($usuario->rolActivo()?->slug)) {
            abort(422, 'Su perfil exige la verificación en dos pasos; no se puede desactivar. Si cambió de teléfono, pida al administrador que la restablezca.');
        }

        DosFactor::desactivar($usuario);
        Actividad::registrar('seguridad', '2fa_desactivar', 'Desactivó la verificación en dos pasos', $usuario);
        Notificador::enviar($usuario->id, 'seguridad_cuenta', 'Desactivó la verificación en dos pasos',
            'Si no fue usted, cambie su contraseña y avise al administrador.', '/mi-perfil');

        return response()->json(['message' => 'Verificación en dos pasos desactivada.']);
    }

    public function regenerarCodigos(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $this->validarPassword($request);
        if (! $usuario->dos_factor_activo_at) {
            abort(422, 'La verificación en dos pasos no está activa.');
        }

        $codigos = DosFactor::regenerarCodigos($usuario);
        Actividad::registrar('seguridad', '2fa_codigos', 'Generó nuevos códigos de recuperación', $usuario);

        return response()->json([
            'message' => 'Se generaron nuevos códigos. Los anteriores ya no sirven.',
            'codigos' => $codigos,
        ]);
    }

    private function validarPassword(Request $request): void
    {
        $datos = $request->validate(['password' => ['required', 'string']], [
            'password.required' => 'Ingrese su contraseña para confirmar.',
        ]);
        if (! Hash::check($datos['password'], $request->user()->password)) {
            throw ValidationException::withMessages(['password' => 'La contraseña no es correcta.']);
        }
    }
}
