<?php

namespace App\Services;

use App\Models\User;
use chillerlan\QRCode\Common\EccLevel;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use PragmaRX\Google2FA\Google2FA;

/**
 * Doble factor con aplicacion autenticadora (TOTP, codigos de 6 digitos)
 * y codigos de recuperacion de un solo uso.
 */
class DosFactor
{
    private const CODIGOS = 8;

    public static function motor(): Google2FA
    {
        return new Google2FA();
    }

    /** Clave nueva (aun sin activar) y su QR para escanear. */
    public static function iniciar(User $usuario): array
    {
        $secreto = self::motor()->generateSecretKey(32);
        Cache::put(self::claveCache($usuario), $secreto, now()->addMinutes(15));

        $emisor = (string) (Configuracion::valor('institucion.sigla') ?: Configuracion::valor('institucion.nombre_sistema', 'SRP'));
        $url = self::motor()->getQRCodeUrl($emisor, $usuario->username, $secreto);
        $qr = (new QRCode(new QROptions(['outputBase64' => true, 'eccLevel' => EccLevel::M, 'scale' => 5])))->render($url);

        return ['secreto' => trim(chunk_split($secreto, 4, ' ')), 'qr' => $qr];
    }

    /** Activa el doble factor si el codigo coincide con la clave pendiente. Devuelve los codigos de recuperacion. */
    public static function confirmar(User $usuario, string $codigo): ?array
    {
        $secreto = Cache::get(self::claveCache($usuario));
        if (! $secreto || ! self::motor()->verifyKey($secreto, self::limpiar($codigo), 1)) {
            return null;
        }
        Cache::forget(self::claveCache($usuario));
        $codigos = self::nuevosCodigos();
        $usuario->forceFill([
            'dos_factor_secreto' => $secreto,
            'dos_factor_codigos' => array_map(fn ($c) => Hash::make(str_replace('-', '', $c)), $codigos),
            'dos_factor_activo_at' => now(),
        ])->saveQuietly();

        return $codigos;
    }

    public static function desactivar(User $usuario): void
    {
        $usuario->forceFill(['dos_factor_secreto' => null, 'dos_factor_codigos' => null, 'dos_factor_activo_at' => null])->saveQuietly();
    }

    public static function regenerarCodigos(User $usuario): array
    {
        $codigos = self::nuevosCodigos();
        $usuario->forceFill(['dos_factor_codigos' => array_map(fn ($c) => Hash::make(str_replace('-', '', $c)), $codigos)])->saveQuietly();

        return $codigos;
    }

    /** Verifica un codigo de la aplicacion o, si no, un codigo de recuperacion (que se consume). */
    public static function verificar(User $usuario, string $codigo): ?string
    {
        if (! $usuario->dos_factor_activo_at || ! $usuario->dos_factor_secreto) {
            return null;
        }
        $limpio = self::limpiar($codigo);
        if (preg_match('/^\d{6}$/', $limpio)) {
            // Un codigo ya usado no vuelve a servir: se guarda el ultimo intervalo aceptado.
            $claveUltimo = 'dos_factor_ultimo:'.$usuario->id;
            $intervalo = self::motor()->verifyKeyNewer($usuario->dos_factor_secreto, $limpio, (int) Cache::get($claveUltimo, 0), 1);
            if ($intervalo !== false) {
                Cache::put($claveUltimo, (int) $intervalo, now()->addMinutes(5));

                return 'aplicacion';
            }
        }

        $recuperacion = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $codigo));
        $hashes = $usuario->dos_factor_codigos ?? [];
        foreach ($hashes as $i => $hash) {
            if (Hash::check($recuperacion, $hash)) {
                unset($hashes[$i]);
                $usuario->forceFill(['dos_factor_codigos' => array_values($hashes)])->saveQuietly();

                return 'recuperacion';
            }
        }

        return null;
    }

    public static function codigosRestantes(User $usuario): int
    {
        return count($usuario->dos_factor_codigos ?? []);
    }

    /** Sin 0/O, 1/I/L para que no se confundan al copiarlos a mano. */
    private const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    private static function nuevosCodigos(): array
    {
        $parte = fn () => implode('', array_map(fn () => self::ALFABETO[random_int(0, strlen(self::ALFABETO) - 1)], range(1, 5)));

        return array_map(fn () => $parte().'-'.$parte(), range(1, self::CODIGOS));
    }

    private static function limpiar(string $codigo): string
    {
        return preg_replace('/\s+/', '', $codigo);
    }

    private static function claveCache(User $usuario): string
    {
        return 'dos_factor_pendiente:'.$usuario->id;
    }
}
