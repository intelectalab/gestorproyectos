<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Proyecto;
use App\Models\User;
use App\Services\AvanceProyecto;
use App\Services\BorradoFisico;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Validation\ValidationException;

/**
 * Papelera: lista los registros con borrado logico y permite restaurarlos.
 * Solo para el perfil administrador. El superadministrador ademas puede eliminarlos
 * fisicamente (BorradoFisico), salvo lo que otros registros todavia usan.
 */
class PapeleraController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->soloAdministrador($request);

        $tipos = config('papelera.tipos');
        $porPagina = min(max((int) $request->input('por_pagina', 15), 5), 100);
        $texto = mb_strtolower(trim((string) $request->input('q')));

        $tiposUsados = collect($tipos)->filter(fn ($d, $t) => ! $request->filled('tipo') || $request->input('tipo') === $t);

        $esSuperadmin = (bool) $request->user()->es_superadmin;

        // Primero un indice liviano (id y fecha) de todos los tipos; los registros completos
        // solo se cargan para la pagina que se muestra.
        $indice = collect();
        foreach ($tiposUsados as $tipo => $definicion) {
            $query = $definicion['modelo']::onlyTrashed();
            if ($tipo === 'usuarios' && ! $esSuperadmin) {
                $query->where('es_superadmin', false);
            }
            $query->toBase()->get(['id', 'deleted_at'])
                ->each(fn ($f) => $indice->push(['tipo' => $tipo, 'id' => $f->id, 'deleted_at' => (string) $f->deleted_at]));
        }
        $indice = $indice->sortByDesc('deleted_at')->values();

        if ($texto !== '') {
            // La busqueda necesita la descripcion de cada registro: se revisa por tipo, en bloques.
            $coinciden = collect();
            foreach ($tiposUsados as $tipo => $definicion) {
                $query = $definicion['modelo']::onlyTrashed();
                if ($tipo === 'usuarios' && ! $esSuperadmin) {
                    $query->where('es_superadmin', false);
                }
                $query->chunkById(200, function ($registros) use ($tipo, $texto, $coinciden) {
                    foreach ($registros as $registro) {
                        if (str_contains(mb_strtolower($registro->descripcionActividad()), $texto)) {
                            $coinciden->push($tipo.':'.$registro->id);
                        }
                    }
                });
            }
            $indice = $indice->filter(fn ($f) => $coinciden->contains($f['tipo'].':'.$f['id']))->values();
        }

        $paginaActual = max(1, (int) $request->input('page', 1));
        $enPagina = $indice->forPage($paginaActual, $porPagina)->values();
        $registros = $enPagina->groupBy('tipo')->map(fn ($filas, $tipo) => $tipos[$tipo]['modelo']::onlyTrashed()
            ->whereIn('id', $filas->pluck('id'))->get()->keyBy('id'));
        $eliminadores = User::withTrashed()->whereIn('id', $registros->flatten()->pluck('deleted_by')->filter()->unique())
            ->get(['id', 'nombres', 'apellidos'])->keyBy('id');

        $elementos = $enPagina->map(function ($fila) use ($registros, $eliminadores, $tipos) {
            $registro = $registros[$fila['tipo']][$fila['id']] ?? null;
            if (! $registro) {
                return null;
            }
            $eliminador = $eliminadores[$registro->deleted_by] ?? null;

            return [
                'tipo' => $fila['tipo'],
                'tipo_nombre' => etiqueta($tipos[$fila['tipo']]['etiqueta']),
                'id' => $registro->id,
                'descripcion' => $registro->descripcionActividad(),
                'eliminado_por' => $eliminador ? $eliminador->nombre_completo : null,
                'eliminado_at' => $registro->deleted_at->format('Y-m-d H:i:s'),
            ];
        })->filter()->values();

        $pagina = new LengthAwarePaginator($elementos, $indice->count(), $porPagina, $paginaActual);

        // Total de toda la Papelera, sin filtros: lo que borraria "Vaciar papelera".
        $totalPapelera = collect($tipos)->sum(function ($d, $t) use ($esSuperadmin) {
            $query = $d['modelo']::onlyTrashed();
            if ($t === 'usuarios' && ! $esSuperadmin) {
                $query->where('es_superadmin', false);
            }

            return $query->count();
        });

        return response()->json([
            ...$pagina->toArray(),
            'total_papelera' => $totalPapelera,
            'tipos' => collect($tipos)->map(fn ($d, $t) => ['valor' => $t, 'nombre' => etiqueta($d['etiqueta'], 'plural')])->values(),
        ]);
    }

    public function restaurar(Request $request, string $tipo, int $id): JsonResponse
    {
        $this->soloAdministrador($request);

        $definicion = config("papelera.tipos.$tipo");
        if (! $definicion) {
            abort(404, 'El tipo de registro no existe en la Papelera.');
        }

        $registro = $definicion['modelo']::onlyTrashed()->find($id);
        if (! $registro) {
            abort(404, 'El registro ya no está en la Papelera. Es posible que otra persona lo haya restaurado.');
        }

        if (method_exists($registro, 'validarRestauracion') && ($motivo = $registro->validarRestauracion())) {
            abort(422, $motivo);
        }

        $registro->restore();

        // Lo restaurado puede cambiar el avance y el semaforo del proyecto (entregables, actividades...).
        $proyecto = $registro instanceof Proyecto ? $registro
            : ($registro->getAttribute('proyecto_id') ? Proyecto::find($registro->getAttribute('proyecto_id')) : null);
        if ($proyecto) {
            AvanceProyecto::recalcular($proyecto);
        }

        return response()->json([
            'message' => 'Se restauró '.etiqueta_con_articulo($definicion['etiqueta']).' "'.$registro->descripcionActividad().'".',
        ]);
    }

    /**
     * Borrado físico definitivo de un registro y sus archivos adjuntos.
     * Exclusivo para superadministrador.
     */
    public function destruir(Request $request, string $tipo, int $id): JsonResponse
    {
        $this->soloSuperadministrador($request);

        $definicion = config("papelera.tipos.$tipo");
        if (! $definicion) {
            abort(404, 'El tipo de registro no existe en la Papelera.');
        }

        $registro = $definicion['modelo']::onlyTrashed()->find($id);
        if (! $registro) {
            abort(404, 'El registro no se encuentra en la Papelera.');
        }

        $descripcion = method_exists($registro, 'descripcionActividad') ? $registro->descripcionActividad() : (string) $registro->id;
        BorradoFisico::eliminar($registro, $request->user());

        return response()->json([
            'message' => 'Se eliminó definitivamente de forma física '.etiqueta_con_articulo($definicion['etiqueta']).' "'.$descripcion.'".',
        ]);
    }

    /**
     * Vacía completamente la Papelera, eliminando físicamente todos los registros y archivos.
     * Exclusivo para superadministrador.
     */
    public function vaciar(Request $request): JsonResponse
    {
        $this->soloSuperadministrador($request);

        $tipos = config('papelera.tipos');
        // Primero lo que contiene a otros registros (un proyecto se lleva sus entregables, actas...).
        $orden = collect(BorradoFisico::ORDEN_VACIAR)->filter(fn ($t) => isset($tipos[$t]))
            ->merge(array_keys($tipos))->unique();

        $total = 0;
        $omitidos = [];
        foreach ($orden as $tipo) {
            $modelo = $tipos[$tipo]['modelo'];
            foreach (BorradoFisico::pendientes($modelo) as $id) {
                // Puede haber caido junto con su padre en una vuelta anterior.
                $registro = $modelo::onlyTrashed()->find($id);
                if (! $registro) {
                    continue;
                }
                try {
                    BorradoFisico::eliminar($registro, $request->user());
                    $total++;
                } catch (ValidationException $e) {
                    $omitidos[] = $registro->descripcionActividad().': '.collect($e->errors())->flatten()->first();
                }
            }
        }

        $mensaje = "Se eliminaron definitivamente {$total} registro(s) de la Papelera con sus archivos.";
        if ($omitidos) {
            $mensaje .= ' Quedaron '.count($omitidos).' en la Papelera porque otros registros los usan.';
        }

        return response()->json(['message' => $mensaje, 'eliminados' => $total, 'omitidos' => $omitidos]);
    }

    private function soloAdministrador(Request $request): void
    {
        $usuario = $request->user();
        if (! $usuario->es_superadmin && $usuario->rolActivo()?->slug !== 'administrador') {
            abort(403, 'La Papelera solo está disponible para el perfil administrador.');
        }
    }

    private function soloSuperadministrador(Request $request): void
    {
        $usuario = $request->user();
        if (! $usuario->es_superadmin) {
            abort(403, 'Solo el superadministrador tiene autorización para realizar el borrado físico definitivo de registros y archivos.');
        }
    }
}
