<?php

namespace App\Http\Middleware;

use App\Services\PoliticaSeguridad;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

/**
 * Valida en cada peticion:
 *  - que la cuenta siga activa y el perfil siga asignado;
 *  - la inactividad de la sesion (salvo "Recordarme");
 *  - el cambio de contrasena obligatorio (temporal o vencida);
 *  - el doble factor obligatorio para el perfil;
 *  - lo que no se permite en una sesion de soporte.
 */
class VerificarSesion
{
    /** Rutas que una sesion de soporte no puede usar. */
    private const PROHIBIDAS_EN_SOPORTE = ['auth.cambiar-password', 'dosfactor.*', 'usuarios.ingresar-como'];

    public function handle(Request $request, Closure $next): Response
    {
        $usuario = $request->user();
        if (! $usuario) {
            return $next($request);
        }
        $token = $usuario->currentAccessToken();

        if ($usuario->estado !== 'activo') {
            $token?->delete();

            return response()->json(['message' => 'Su cuenta fue desactivada. Comuníquese con el administrador.', 'codigo' => 'CUENTA_INACTIVA'], 401);
        }

        $rol = $usuario->rolActivo();
        $rolValido = $rol && $usuario->roles()->where('roles.id', $rol->id)->where('roles.activo', true)->exists();
        if (! $rolValido) {
            $token?->delete();

            return response()->json(['message' => 'El perfil con el que ingresó ya no está disponible para su cuenta. Inicie sesión nuevamente.', 'codigo' => 'ROL_NO_DISPONIBLE'], 401);
        }

        // Inactividad: las consultas automaticas (X-Automatica) no cuentan como actividad.
        $minutos = PoliticaSeguridad::minutosInactividad();
        if ($token && $minutos > 0 && ! $token->recordar) {
            $clave = 'sesion.actividad.'.$token->id;
            // Se guarda como timestamp: la cache no deserializa objetos.
            $ultima = Cache::get($clave);
            if (is_int($ultima) && now()->timestamp - $ultima >= $minutos * 60) {
                $token->delete();
                Cache::forget($clave);

                return response()->json(['message' => "Su sesión se cerró por {$minutos} minutos sin actividad. Inicie sesión nuevamente.", 'codigo' => 'SESION_INACTIVA'], 401);
            }
            if (! is_int($ultima) || ! $request->hasHeader('X-Automatica')) {
                Cache::put($clave, now()->timestamp, now()->addMinutes($minutos + 60));
            }
        }

        $soporte = $token?->impersonado_por !== null;
        if ($soporte && $request->routeIs(...self::PROHIBIDAS_EN_SOPORTE)) {
            return response()->json(['message' => 'Esta acción no está disponible en una sesión de soporte. Vuelva a su cuenta.', 'codigo' => 'SESION_SOPORTE'], 403);
        }

        if (! $soporte && ($usuario->debe_cambiar_password || PoliticaSeguridad::passwordVencida($usuario)) && ! $request->routeIs('auth.*')) {
            return response()->json([
                'message' => $usuario->debe_cambiar_password ? 'Debe cambiar su contraseña temporal antes de continuar.' : 'Su contraseña venció. Cámbiela para continuar.',
                'codigo' => 'DEBE_CAMBIAR_PASSWORD',
            ], 403);
        }

        if (! $soporte && PoliticaSeguridad::requiere2fa($rol->slug) && ! $usuario->dos_factor_activo_at
            && ! $request->routeIs('auth.*', 'dosfactor.*')) {
            return response()->json([
                'message' => 'Su perfil exige verificación en dos pasos. Actívela en Mi perfil para continuar.',
                'codigo' => 'DEBE_CONFIGURAR_2FA',
            ], 403);
        }

        return $next($request);
    }
}
