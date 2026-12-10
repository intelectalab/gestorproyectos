<?php

namespace App\Services;

use Illuminate\Support\Facades\Config;

/**
 * Aplica el servidor de correo configurado por el superadministrador.
 * Si no esta activo, Laravel usa lo que diga el archivo .env.
 */
class CorreoSistema
{
    public static function aplicar(): bool
    {
        if (! Configuracion::valor('correo.activo', false)) {
            return false;
        }

        $cifrado = Configuracion::valor('correo.cifrado', 'tls');

        Config::set('mail.default', 'smtp');
        Config::set('mail.mailers.smtp', [
            'transport' => 'smtp',
            'scheme' => $cifrado === 'ssl' ? 'smtps' : 'smtp',
            'host' => Configuracion::valor('correo.host'),
            'port' => (int) Configuracion::valor('correo.puerto', 587),
            'username' => Configuracion::valor('correo.usuario'),
            'password' => Configuracion::valor('correo.password'),
            'timeout' => 20,
            'local_domain' => parse_url((string) config('app.url'), PHP_URL_HOST),
        ]);
        Config::set('mail.from', [
            'address' => Configuracion::valor('correo.remitente_correo', config('mail.from.address')),
            'name' => Configuracion::valor('correo.remitente_nombre', config('mail.from.name')),
        ]);

        // Descarta el transporte ya creado para que tome los nuevos datos.
        app('mail.manager')->purge('smtp');

        return true;
    }
}
