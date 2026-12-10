<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Catalogo;
use App\Models\Constancia;
use App\Models\Proyecto;
use App\Models\ProyectoIntegrante;
use App\Services\Configuracion;
use App\Services\Constancias;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Portal publico (sin iniciar sesion). Solo muestra proyectos marcados como
 * publicados y, de cada uno, los campos que el administrador eligio en
 * "Visibilidad". Nunca muestra DNI, correos ni telefonos.
 */
class PortalController extends Controller
{
    public function proyectos(Request $request): JsonResponse
    {
        $this->exigirActivo();
        $porPagina = min(max((int) $request->input('por_pagina', 12), 6), 48);

        $pagina = $this->publicados()
            ->when($request->filled('q'), function ($q) use ($request) {
                $texto = '%'.trim($request->input('q')).'%';
                // La entidad solo se busca en proyectos que la muestran.
                $q->where(fn ($w) => $w->where('codigo', 'like', $texto)->orWhere('titulo', 'like', $texto)
                    ->orWhere(fn ($e) => $e->whereJsonContains('visibilidad_publica', 'entidad')
                        ->whereHas('entidad', fn ($x) => $x->where('razon_social', 'like', $texto))));
            })
            ->when($request->filled('categoria_id'), fn ($q) => $q->where('categoria_id', $request->integer('categoria_id'))->whereJsonContains('visibilidad_publica', 'categoria'))
            ->when(in_array($request->input('estado'), ['en_ejecucion', 'culminado'], true), fn ($q) => $q->where('estado', $request->input('estado')))
            ->when($request->filled('anio'), fn ($q) => $q->whereYear('fecha_inicio', $request->integer('anio'))->whereJsonContains('visibilidad_publica', 'fechas'))
            ->orderByDesc('fecha_inicio')->orderByDesc('id')
            ->paginate($porPagina);
        $pagina->getCollection()->transform(fn (Proyecto $p) => $this->formato($p, false));

        return response()->json($pagina);
    }

    public function opciones(): JsonResponse
    {
        $this->exigirActivo();
        $catalogo = Catalogo::where('codigo', 'categorias_proyecto')->first();

        return response()->json([
            'titulo' => Configuracion::valor('portal.titulo'),
            'descripcion' => Configuracion::valor('portal.descripcion'),
            'categorias' => $catalogo ? $catalogo->items()->where('activo', true)->orderBy('orden')->orderBy('nombre')->get(['id', 'nombre']) : [],
            'anios' => $this->publicados()->whereJsonContains('visibilidad_publica', 'fechas')->whereNotNull('fecha_inicio')
                ->selectRaw('DISTINCT YEAR(fecha_inicio) AS anio')->orderByDesc('anio')->pluck('anio'),
        ]);
    }

    public function proyecto(string $codigo): JsonResponse
    {
        $this->exigirActivo();
        $proyecto = $this->publicados()->where('codigo', $codigo)->first();
        if (! $proyecto) {
            abort(404, 'El proyecto no existe o no está publicado.');
        }

        return response()->json($this->formato($proyecto, true));
    }

    /** Verificacion de una constancia por su codigo (el QR lleva a esta consulta). */
    public function constancia(string $codigo): JsonResponse
    {
        $constancia = Constancia::where('codigo', mb_strtoupper(trim($codigo)))->first();
        if (! $constancia) {
            abort(404, 'No encontramos una constancia con ese código. Revise que esté escrito igual que en el documento, con guiones.');
        }

        return response()->json(Constancias::publica($constancia));
    }

    // ------------------------------------------------------------------

    private function exigirActivo(): void
    {
        if (! Configuracion::valor('portal.activo', true)) {
            abort(404, 'El portal público no está disponible.');
        }
    }

    private function publicados(): Builder
    {
        return Proyecto::with(['fases', 'entidad:id,razon_social,tipo_entidad_id', 'entidad.tipo:id,nombre', 'categoria:id,nombre', 'integrantes.usuario:id,nombres,apellidos'])
            ->where('publicado', true)->whereIn('estado', ['en_ejecucion', 'suspendido', 'culminado']);
    }

    private function formato(Proyecto $p, bool $detalle): array
    {
        $ver = fn (string $campo) => in_array($campo, $p->visibilidad_publica ?? [], true);
        $fase = $p->faseActual();
        $constancia = $p->estado === 'culminado' ? $p->constancias()->whereNull('user_id')->where('estado', 'vigente')->value('codigo') : null;

        return [
            'codigo' => $p->codigo,
            'titulo' => $p->titulo,
            'estado' => $p->estado,
            'estado_nombre' => Proyecto::ESTADOS[$p->estado] ?? $p->estado,
            'resumen' => $ver('resumen') ? $p->resumen : null,
            'categoria' => $ver('categoria') ? $p->categoria?->nombre : null,
            'entidad' => $ver('entidad') ? $p->entidad?->razon_social : null,
            'tipo_entidad' => $ver('entidad') ? $p->entidad?->tipo?->nombre : null,
            'fecha_inicio' => $ver('fechas') ? $p->fecha_inicio?->format('Y-m-d') : null,
            'fecha_fin' => $ver('fechas') ? $p->fecha_fin?->format('Y-m-d') : null,
            'avance' => $ver('fase_avance') ? $p->avance : null,
            'fase_actual' => $ver('fase_avance') && $p->estado !== 'culminado' && $fase ? $fase->orden.'. '.$fase->nombre : null,
            'constancia' => $constancia,
            ...($detalle ? [
                'fases' => $ver('fase_avance') ? $p->fases->map(fn ($f) => [
                    'orden' => $f->orden, 'nombre' => $f->nombre,
                    'estado' => $p->estado === 'culminado' ? 'aprobada' : $f->estado,
                ])->values() : [],
                // Solo titulo, tipo, fecha y enlace: las evidencias nunca son publicas.
                'resultados' => $ver('resultados') ? $p->resultados()->with('tipo:id,nombre')->where('es_publico', true)
                    ->orderByDesc('fecha')->get()
                    ->map(fn ($r) => ['tipo' => $r->tipo?->nombre, 'titulo' => $r->titulo, 'descripcion' => $r->descripcion,
                        'fecha' => $r->fecha?->format('Y-m-d'), 'enlace' => $r->enlace])->values() : [],
                'equipo' => $ver('equipo') ? $p->integrantes->sortBy(fn ($i) => array_search($i->cargo, ['jefe_principal', 'co_jefe', 'consultor_principal', 'co_consultor'], true))
                    ->map(fn ($i) => ['nombre' => $i->usuario?->nombre_completo, 'cargo' => ProyectoIntegrante::nombreCargo($i->cargo)])->values() : [],
                'actualizado' => $p->updated_at?->format('Y-m-d'),
            ] : []),
        ];
    }
}
