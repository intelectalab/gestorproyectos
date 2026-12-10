<?php

namespace App\Http\Middleware;

use App\Services\AccesoProyectos;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Rutas del trabajo interno del equipo (hilos, consultas, calificaciones, actas, equipo,
 * historial...) que la contraparte no usa, aunque tenga "ver" en el modulo Proyectos.
 */
class NoContraparte
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user() && AccesoProyectos::esContraparte($request->user())) {
            abort(403, 'Esta opción es del equipo del proyecto y no está disponible para el perfil '.mb_strtolower(etiqueta('rol.contraparte')).'.');
        }

        return $next($request);
    }
}
