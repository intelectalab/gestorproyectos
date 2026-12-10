<?php

namespace App\Services;

use App\Models\Distrito;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Consulta de RUC y DNI en un proveedor externo.
 * Queda preparada pero desactivada hasta que se configure el token.
 */
class ConsultaExterna
{
    private const PROVEEDORES = [
        'apis_net_pe' => [
            'nombre' => 'apis.net.pe',
            'ruc' => 'https://api.apis.net.pe/v2/sunat/ruc',
            'dni' => 'https://api.apis.net.pe/v2/reniec/dni',
        ],
        'decolecta' => [
            'nombre' => 'decolecta.com',
            'ruc' => 'https://api.decolecta.com/v1/sunat/ruc',
            'dni' => 'https://api.decolecta.com/v1/reniec/dni',
        ],
    ];

    public static function proveedores(): array
    {
        return collect(self::PROVEEDORES)->map(fn ($p, $clave) => ['valor' => $clave, 'nombre' => $p['nombre']])->values()->all();
    }

    /** Devuelve ['razon_social', 'direccion', 'distrito_id', 'estado', 'condicion'] o aborta con un mensaje claro. */
    public static function ruc(string $ruc): array
    {
        if (! Configuracion::valor('consultas.ruc_activa', false)) {
            abort(422, 'La consulta de RUC en línea está desactivada. Un administrador puede activarla en Configuración general > Consultas externas.');
        }

        $d = self::consultar('ruc', $ruc, 'RUC', 'SUNAT no tiene registrado el RUC '.$ruc.'.');
        $ubigeo = $d['ubigeo'] ?? null;

        return [
            'razon_social' => $d['razonSocial'] ?? $d['razon_social'] ?? null,
            'direccion' => $d['direccion'] ?? null,
            'distrito_id' => $ubigeo && Distrito::whereKey($ubigeo)->exists() ? $ubigeo : null,
            'estado' => $d['estado'] ?? null,
            'condicion' => $d['condicion'] ?? null,
        ];
    }

    /** Devuelve ['nombres', 'apellidos'] de un DNI o aborta con un mensaje claro. */
    public static function dni(string $dni): array
    {
        if (! Configuracion::valor('consultas.dni_activa', false)) {
            abort(422, 'La consulta de DNI en línea está desactivada. Un administrador puede activarla en Configuración general > Consultas externas.');
        }

        $d = self::consultar('dni', $dni, 'DNI', 'RENIEC no devolvió datos para el DNI '.$dni.'.');

        $nombres = $d['nombres'] ?? $d['first_name'] ?? null;
        $apellidos = trim(implode(' ', array_filter([
            $d['apellidoPaterno'] ?? $d['first_last_name'] ?? null,
            $d['apellidoMaterno'] ?? $d['second_last_name'] ?? null,
        ])));

        return [
            'nombres' => $nombres ? mb_convert_case($nombres, MB_CASE_TITLE) : null,
            'apellidos' => $apellidos ? mb_convert_case($apellidos, MB_CASE_TITLE) : null,
        ];
    }

    /** Llamada comun al proveedor configurado. */
    private static function consultar(string $tipo, string $numero, string $nombreDoc, string $noEncontrado): array
    {
        $token = Configuracion::valor('consultas.token');
        $proveedor = self::PROVEEDORES[Configuracion::valor('consultas.proveedor', 'apis_net_pe')] ?? null;
        if (! $token || ! $proveedor) {
            abort(422, 'Falta configurar el proveedor o el token de consultas externas.');
        }

        try {
            $respuesta = Http::withToken($token)->acceptJson()->timeout(10)->get($proveedor[$tipo], ['numero' => $numero]);
        } catch (ConnectionException) {
            abort(503, "No se pudo conectar con el servicio de consulta de {$nombreDoc}. Intente más tarde o llene los datos a mano.");
        }

        if ($respuesta->status() === 401 || $respuesta->status() === 403) {
            abort(422, 'El proveedor rechazó el token de consultas. Revise el token en Configuración general.');
        }
        if ($respuesta->status() === 404 || $respuesta->status() === 422) {
            abort(404, $noEncontrado);
        }
        if (! $respuesta->successful()) {
            abort(503, "El servicio de consulta de {$nombreDoc} respondió con un error ({$respuesta->status()}). Llene los datos a mano.");
        }

        return $respuesta->json() ?? [];
    }
}
