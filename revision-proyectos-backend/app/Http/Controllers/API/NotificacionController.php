<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Notificacion;
use App\Models\NotificacionPreferencia;
use App\Services\Actividad;
use App\Services\Notificador;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Notificaciones de la persona que consulta y sus preferencias de correo. */
class NotificacionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $porPagina = min(max((int) $request->input('por_pagina', 20), 5), 100);
        $pagina = Notificacion::with('proyecto:id,codigo')->where('user_id', $request->user()->id)
            ->when($request->input('estado') === 'no_leidas', fn ($q) => $q->whereNull('leida_at'))
            ->when($request->filled('tipo'), fn ($q) => $q->where('tipo', $request->input('tipo')))
            ->orderByDesc('id')->paginate($porPagina);
        $pagina->getCollection()->transform(fn (Notificacion $n) => $n->resumen());

        return response()->json([
            ...$pagina->toArray(),
            'no_leidas' => $this->noLeidas($request),
            'tipos' => collect(config('notificaciones.tipos'))->map(fn ($t, $clave) => ['valor' => $clave, 'nombre' => Notificador::nombreTipo($clave)])->values(),
        ]);
    }

    /** Para la campana: cantidad sin leer y las ultimas. */
    public function resumen(Request $request): JsonResponse
    {
        return response()->json([
            'no_leidas' => $this->noLeidas($request),
            'ultimas' => Notificacion::with('proyecto:id,codigo')->where('user_id', $request->user()->id)
                ->orderByDesc('id')->limit(8)->get()->map(fn ($n) => $n->resumen()),
        ]);
    }

    public function leer(Request $request, Notificacion $notificacion): JsonResponse
    {
        $this->verificar($request, $notificacion);
        if (! $notificacion->leida_at) {
            $notificacion->forceFill(['leida_at' => now()])->save();
        }

        return response()->json(['no_leidas' => $this->noLeidas($request)]);
    }

    public function leerTodas(Request $request): JsonResponse
    {
        $total = Notificacion::where('user_id', $request->user()->id)->whereNull('leida_at')->update(['leida_at' => now()]);

        return response()->json(['message' => $total ? "Se marcaron {$total} notificación(es) como leídas." : 'No tenía notificaciones sin leer.', 'no_leidas' => 0]);
    }

    /** Quita la notificacion de la lista (borrado logico). */
    public function destroy(Request $request, Notificacion $notificacion): JsonResponse
    {
        $this->verificar($request, $notificacion);
        $notificacion->delete();

        return response()->json(['message' => 'Notificación quitada.', 'no_leidas' => $this->noLeidas($request)]);
    }

    public function preferencias(Request $request): JsonResponse
    {
        $guardadas = NotificacionPreferencia::where('user_id', $request->user()->id)->pluck('por_correo', 'tipo');

        return response()->json([
            'tiene_correo' => (bool) $request->user()->email,
            'tipos' => collect(config('notificaciones.tipos'))->map(fn ($t, $clave) => [
                'tipo' => $clave,
                'nombre' => Notificador::nombreTipo($clave),
                'grupo' => $t[1],
                'por_correo' => (bool) ($guardadas[$clave] ?? $t[2]),
            ])->values(),
        ]);
    }

    public function guardarPreferencias(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'preferencias' => ['required', 'array'],
            'preferencias.*.tipo' => ['required', Rule::in(array_keys(config('notificaciones.tipos')))],
            'preferencias.*.por_correo' => ['required', 'boolean'],
        ], ['preferencias.*.tipo.in' => 'Uno de los tipos de notificación no existe.']);

        $usuario = $request->user();
        $cambios = [];
        foreach ($datos['preferencias'] as $p) {
            $antes = Notificador::quiereCorreo($usuario->id, $p['tipo']);
            NotificacionPreferencia::updateOrCreate(['user_id' => $usuario->id, 'tipo' => $p['tipo']], ['por_correo' => $p['por_correo']]);
            if ($antes !== (bool) $p['por_correo']) {
                $cambios[$p['tipo']] = $p['por_correo'] ? 'con correo' : 'sin correo';
            }
        }
        if ($cambios) {
            Actividad::registrar('notificaciones', 'preferencias', 'Cambió sus preferencias de correo ('.count($cambios).' tipo(s))', $usuario, null, $cambios);
        }

        return response()->json(['message' => $cambios ? 'Preferencias guardadas.' : 'No hay cambios que guardar.']);
    }

    private function verificar(Request $request, Notificacion $notificacion): void
    {
        if ($notificacion->user_id !== $request->user()->id) {
            abort(404, 'La notificación no existe.');
        }
    }

    private function noLeidas(Request $request): int
    {
        return Notificacion::where('user_id', $request->user()->id)->whereNull('leida_at')->count();
    }
}
