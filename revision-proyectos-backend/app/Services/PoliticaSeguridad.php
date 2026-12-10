<?php

namespace App\Services;

use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/**
 * Reglas de seguridad configurables desde el modulo "Seguridad":
 * contrasenas (longitud, complejidad, caducidad, historial), doble factor
 * obligatorio por perfil e inactividad de la sesion.
 */
class PoliticaSeguridad
{
    /** Regla de validacion de contrasenas segun la politica vigente. */
    public static function reglaPassword(): Password
    {
        $regla = Password::min(max(8, (int) Configuracion::valor('seguridad.password_longitud', 10)));
        if (Configuracion::valor('seguridad.password_mayusculas', true)) {
            $regla->mixedCase();
        }
        if (Configuracion::valor('seguridad.password_numeros', true)) {
            $regla->numbers();
        }
        if (Configuracion::valor('seguridad.password_simbolos', true)) {
            $regla->symbols();
        }

        return $regla;
    }

    /** Politica de contrasenas para que el frontend muestre la lista de requisitos. */
    public static function requisitos(): array
    {
        return [
            'longitud' => max(8, (int) Configuracion::valor('seguridad.password_longitud', 10)),
            'mayusculas' => (bool) Configuracion::valor('seguridad.password_mayusculas', true),
            'numeros' => (bool) Configuracion::valor('seguridad.password_numeros', true),
            'simbolos' => (bool) Configuracion::valor('seguridad.password_simbolos', true),
            'historial' => (int) Configuracion::valor('seguridad.password_historial', 5),
        ];
    }

    /** Texto de ayuda con la politica (para mostrar junto al campo). */
    public static function descripcion(): string
    {
        $partes = ['al menos '.max(8, (int) Configuracion::valor('seguridad.password_longitud', 10)).' caracteres'];
        if (Configuracion::valor('seguridad.password_mayusculas', true)) {
            $partes[] = 'mayúsculas y minúsculas';
        }
        if (Configuracion::valor('seguridad.password_numeros', true)) {
            $partes[] = 'números';
        }
        if (Configuracion::valor('seguridad.password_simbolos', true)) {
            $partes[] = 'símbolos';
        }
        $historial = (int) Configuracion::valor('seguridad.password_historial', 5);

        return 'Use '.implode(', ', $partes).'.'.($historial > 0 ? " No puede repetir sus últimas {$historial} contraseñas." : '');
    }

    /** Rechaza una contrasena usada recientemente (incluida la actual). */
    public static function validarHistorial(User $usuario, string $password, string $campo = 'password'): void
    {
        $cantidad = (int) Configuracion::valor('seguridad.password_historial', 5);
        if ($cantidad <= 0) {
            return;
        }
        $anteriores = DB::table('password_historial')->where('user_id', $usuario->id)->orderByDesc('id')->limit($cantidad)->pluck('password');
        if (Hash::check($password, $usuario->password) || $anteriores->contains(fn ($hash) => Hash::check($password, $hash))) {
            throw ValidationException::withMessages([$campo => "No puede repetir ninguna de sus últimas {$cantidad} contraseñas."]);
        }
    }

    /** Cambia la contrasena guardando la anterior en el historial. */
    public static function cambiar(User $usuario, string $password, bool $temporal = false): void
    {
        if ($usuario->password) {
            DB::table('password_historial')->insert(['user_id' => $usuario->id, 'password' => $usuario->password, 'created_at' => now()]);
        }
        $usuario->forceFill([
            'password' => $password,
            'debe_cambiar_password' => $temporal,
            'password_cambiado_at' => now(),
        ])->saveQuietly();
    }

    /** Fecha en que vence la contrasena (null si no caduca). */
    public static function venceEl(User $usuario): ?Carbon
    {
        $dias = (int) Configuracion::valor('seguridad.password_caducidad_dias', 0);
        if ($dias <= 0) {
            return null;
        }

        return ($usuario->password_cambiado_at ?? $usuario->created_at)?->copy()->addDays($dias);
    }

    public static function passwordVencida(User $usuario): bool
    {
        $vence = self::venceEl($usuario);

        return $vence !== null && $vence->isPast();
    }

    /** Perfiles (slug) que deben usar doble factor. */
    public static function rolesCon2fa(): array
    {
        $valor = Configuracion::valor('seguridad.2fa_roles', []);

        return is_array($valor) ? $valor : (json_decode((string) $valor, true) ?: []);
    }

    public static function requiere2fa(?string $rolSlug): bool
    {
        return $rolSlug !== null && in_array($rolSlug, self::rolesCon2fa(), true);
    }

    /** Minutos sin actividad que cierran la sesion (0 = no aplica). */
    public static function minutosInactividad(): int
    {
        return (int) Configuracion::valor('seguridad.inactividad_minutos', 30);
    }
}
