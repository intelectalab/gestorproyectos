<?php

namespace App\Http\Middleware;

use App\Models\Modulo;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Protege una ruta por modulo y accion segun el rol activo.
 * Uso: ->middleware('permiso:usuarios,crear')
 */
class VerificarPermiso
{
    private const ACCIONES = [
        'ver' => 'ver el módulo',
        'crear' => 'crear registros en el módulo',
        'editar' => 'editar registros en el módulo',
        'eliminar' => 'eliminar registros en el módulo',
    ];

    public function handle(Request $request, Closure $next, string $modulo, string $accion = 'ver'): Response
    {
        $usuario = $request->user();

        if (! $usuario || ! $usuario->puede($modulo, $accion)) {
            $nombre = Modulo::where('slug', $modulo)->first()?->nombre_visible ?? $modulo;
            abort(403, 'No tiene permiso para '.(self::ACCIONES[$accion] ?? $accion).' "'.$nombre.'".');
        }

        return $next($request);
    }
}
