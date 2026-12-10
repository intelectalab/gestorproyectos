<?php

namespace App\Services;

use Database\Seeders\ConfiguracionSeeder;
use Illuminate\Support\Facades\Storage;

/**
 * Personalizacion visual: archivos subidos (logo oscuro, favicon, fondo del login y
 * firma), su direccion publica y los datos de marca de los PDF y los correos.
 * Los archivos van al disco privado y se sirven por controlador. Al subir un archivo
 * solo se guarda en el disco: la configuracion apunta a el recien al pulsar "Guardar".
 */
class Personalizacion
{
    /**
     * tipo => clave de configuracion, prefijo del archivo, extensiones, peso maximo (KB),
     * lado maximo en pixeles (null = sin control), si se sirve sin sesion y nombre.
     */
    public const ARCHIVOS = [
        'logo_oscuro' => ['clave' => 'apariencia.logo_oscuro', 'prefijo' => 'logo-oscuro', 'ext' => ['png', 'jpg', 'jpeg', 'webp'], 'kb' => 1024, 'lado' => 2000, 'publico' => true, 'nombre' => 'logo para fondo oscuro'],
        'favicon' => ['clave' => 'apariencia.favicon', 'prefijo' => 'favicon', 'ext' => ['png', 'ico'], 'kb' => 256, 'lado' => null, 'publico' => true, 'nombre' => 'ícono de la pestaña'],
        'fondo_login' => ['clave' => 'login.fondo_imagen', 'prefijo' => 'fondo-login', 'ext' => ['png', 'jpg', 'jpeg', 'webp'], 'kb' => 2048, 'lado' => 4000, 'publico' => true, 'nombre' => 'imagen de fondo del login'],
        'firma' => ['clave' => 'constancias.firma_imagen', 'prefijo' => 'firma', 'ext' => ['png', 'jpg', 'jpeg'], 'kb' => 512, 'lado' => 2000, 'publico' => false, 'nombre' => 'firma escaneada'],
    ];

    /** La ruta guardada es un archivo de este tipo, subido por el sistema, y existe. */
    public static function rutaValida(string $tipo, mixed $ruta): bool
    {
        $def = self::ARCHIVOS[$tipo] ?? null;
        if (! $def || ! is_string($ruta)) {
            return false;
        }
        $patron = '#^institucion/'.preg_quote($def['prefijo'], '#').'-\d{14}-[a-z0-9]{6}\.('.implode('|', $def['ext']).')$#';

        return (bool) preg_match($patron, $ruta) && Storage::disk('local')->exists($ruta);
    }

    /** Tipo de archivo de una clave de configuracion (o null). */
    public static function tipoDeClave(string $clave): ?string
    {
        foreach (self::ARCHIVOS as $tipo => $def) {
            if ($def['clave'] === $clave) {
                return $tipo;
            }
        }

        return null;
    }

    /** Direccion del archivo configurado, con version para que el navegador no use uno viejo. */
    public static function url(string $tipo, ?string $ruta = null): ?string
    {
        $def = self::ARCHIVOS[$tipo];
        $ruta ??= Configuracion::valor($def['clave']);
        if (! $ruta || ! Storage::disk('local')->exists($ruta)) {
            return null;
        }
        $base = $def['publico'] ? url('/api/publico/archivo/'.$tipo) : url('/api/configuracion/archivo/'.$tipo);

        return $base.'?v='.md5($ruta);
    }

    /** Imagen del disco privado como data URI (dompdf no lee el disco privado por URL). */
    public static function dataUri(?string $ruta): ?string
    {
        if (! $ruta || ! Storage::disk('local')->exists($ruta)) {
            return null;
        }

        return 'data:'.(Storage::disk('local')->mimeType($ruta) ?: 'image/png').';base64,'.base64_encode(Storage::disk('local')->get($ruta));
    }

    /** Color #RRGGBB valido o el color por defecto. */
    public static function color(?string $color = null): string
    {
        $color ??= (string) Configuracion::valor('apariencia.color_primario', '#1D4F91');

        return preg_match('/^#[0-9a-f]{6}$/i', $color) ? $color : '#1D4F91';
    }

    /**
     * Marca comun de los PDF (actas, constancias, reportes). $sobre reemplaza valores
     * de la configuracion: lo usa la vista previa con los valores sin guardar.
     *
     * @return array{nombre: ?string, sistema: ?string, sigla: ?string, pie: ?string, logo: ?string, color: string, franjas: bool}
     */
    public static function marcaPdf(array $sobre = []): array
    {
        $v = fn (string $clave, $porDefecto = null) => array_key_exists($clave, $sobre) ? $sobre[$clave] : Configuracion::valor($clave, $porDefecto);

        return [
            'nombre' => $v('institucion.nombre'),
            'sistema' => $v('institucion.nombre_sistema'),
            'sigla' => $v('institucion.sigla'),
            'pie' => $v('institucion.pie_pdf'),
            'logo' => self::dataUri(Configuracion::valor('institucion.logo')),
            'color' => self::color($v('apariencia.color_primario', '#1D4F91')),
            'franjas' => (bool) $v('pdf.franjas', true),
        ];
    }

    /**
     * Valores originales (los del seeder) de las claves pedidas, ya convertidos a su tipo,
     * para el boton "Restablecer valores originales".
     */
    public static function originales(array $claves): array
    {
        $resultado = [];
        foreach (ConfiguracionSeeder::valores() as [$clave, $valor, $tipo]) {
            if (! in_array($clave, $claves, true) || $tipo === 'secreto') {
                continue;
            }
            $resultado[$clave] = match (true) {
                $valor === null => null,
                $tipo === 'booleano' => $valor === '1',
                $tipo === 'numero' => (int) $valor,
                $tipo === 'json' => json_decode($valor, true),
                default => $valor,
            };
        }

        return $resultado;
    }

    /** El aviso temporal del login sigue vigente (su fecha de fin, en hora de Lima, no paso). */
    public static function avisoVigente(?string $texto, ?string $hasta): bool
    {
        if (! $texto || trim($texto) === '' || ! $hasta) {
            return false;
        }
        $fin = rescue(fn () => \Carbon\Carbon::createFromFormat('Y-m-d H:i', $hasta, 'America/Lima'), null, false);

        return $fin !== null && $fin->isFuture();
    }
}
