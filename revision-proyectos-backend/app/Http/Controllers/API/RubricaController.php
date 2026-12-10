<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Proyecto;
use App\Models\Rubrica;
use App\Services\Actividad;
use App\Traits\ValidaUnicidad;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Rubricas: criterios con peso (suman 100) y niveles de logro que cubren la
 * escala sin huecos ni cruces.
 */
class RubricaController extends Controller
{
    use ValidaUnicidad;

    public function index(): JsonResponse
    {
        $rubricas = Rubrica::with(['criterios', 'niveles'])->orderByDesc('es_predeterminada')->orderBy('nombre')->get()
            ->map(fn (Rubrica $r) => $this->formato($r));

        return response()->json(['rubricas' => $rubricas]);
    }

    public function store(Request $request): JsonResponse
    {
        $datos = $this->validar($request);
        $this->validarUnicos(Rubrica::class, ['nombre' => ['condiciones' => ['nombre' => $datos['nombre']], 'nombre' => 'nombre']], 'rubricas', 'una rúbrica');

        $rubrica = DB::transaction(function () use ($datos) {
            $rubrica = Rubrica::create(collect($datos)->only(['nombre', 'descripcion', 'escala_min', 'escala_max', 'activo'])->all());
            $this->sincronizar($rubrica, $datos);
            $this->marcarPredeterminada($rubrica, $datos['es_predeterminada'] ?? false);

            return $rubrica;
        });

        return response()->json(['message' => 'Rúbrica creada.', 'rubrica' => $this->formato($rubrica->fresh(['criterios', 'niveles']))], 201);
    }

    public function update(Request $request, Rubrica $rubrica): JsonResponse
    {
        $datos = $this->validar($request);
        $this->validarUnicos(Rubrica::class, ['nombre' => ['condiciones' => ['nombre' => $datos['nombre']], 'nombre' => 'nombre']], 'rubricas', 'una rúbrica', $rubrica->id);

        if ($rubrica->es_predeterminada && ! $datos['activo']) {
            throw ValidationException::withMessages(['activo' => 'La rúbrica predeterminada no se puede desactivar. Marque otra como predeterminada primero.']);
        }

        DB::transaction(function () use ($rubrica, $datos) {
            $antes = $this->resumen($rubrica);
            $rubrica->update(collect($datos)->only(['nombre', 'descripcion', 'escala_min', 'escala_max', 'activo'])->all());
            $this->sincronizar($rubrica, $datos);
            $this->marcarPredeterminada($rubrica, $datos['es_predeterminada'] ?? false);
            $despues = $this->resumen($rubrica->fresh(['criterios', 'niveles']));
            if ($antes !== $despues) {
                Actividad::registrar('fases', 'editar', 'Cambió los criterios o niveles de la rúbrica "'.$rubrica->nombre.'"', $rubrica, $antes, $despues);
            }
        });

        return response()->json([
            'message' => 'Rúbrica guardada. Las calificaciones ya registradas no cambian.',
            'rubrica' => $this->formato($rubrica->fresh(['criterios', 'niveles'])),
        ]);
    }

    public function destroy(Rubrica $rubrica): JsonResponse
    {
        if ($rubrica->es_predeterminada) {
            abort(422, 'La rúbrica predeterminada no se puede eliminar. Marque otra como predeterminada primero.');
        }
        $enUso = Proyecto::withTrashed()->where('rubrica_id', $rubrica->id)->count();
        if ($enUso > 0) {
            abort(422, "No se puede eliminar porque la usan {$enUso} proyecto(s). Puede desactivarla para que no se elija en proyectos nuevos.");
        }

        $rubrica->delete();

        return response()->json(['message' => 'La rúbrica se envió a la Papelera.']);
    }

    private function validar(Request $request): array
    {
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:120'],
            'descripcion' => ['nullable', 'string', 'max:255'],
            'escala_min' => ['required', 'numeric', 'min:0', 'max:999'],
            'escala_max' => ['required', 'numeric', 'gt:escala_min', 'max:999'],
            'es_predeterminada' => ['nullable', 'boolean'],
            'activo' => ['required', 'boolean'],
            'criterios' => ['required', 'array', 'min:1', 'max:15'],
            'criterios.*.nombre' => ['required', 'string', 'max:120'],
            'criterios.*.descripcion' => ['nullable', 'string', 'max:255'],
            'criterios.*.peso' => ['required', 'numeric', 'min:1', 'max:100'],
            'niveles' => ['required', 'array', 'min:1', 'max:10'],
            'niveles.*.nombre' => ['required', 'string', 'max:60'],
            'niveles.*.nota_min' => ['required', 'numeric'],
            'niveles.*.nota_max' => ['required', 'numeric'],
        ], [
            'escala_max.gt' => 'La nota máxima debe ser mayor que la mínima.',
            'criterios.required' => 'Agregue al menos un criterio.',
            'criterios.*.nombre.required' => 'Cada criterio debe tener nombre.',
            'criterios.*.peso.min' => 'El peso de cada criterio debe ser al menos 1 %.',
            'niveles.required' => 'Agregue al menos un nivel de logro.',
            'niveles.*.nombre.required' => 'Cada nivel debe tener nombre.',
        ], [
            'escala_min' => 'nota mínima',
            'escala_max' => 'nota máxima',
        ]);

        $suma = round(collect($datos['criterios'])->sum('peso'), 2);
        if (abs($suma - 100) > 0.001) {
            throw ValidationException::withMessages(['criterios' => "Los pesos de los criterios deben sumar 100 %. Ahora suman {$suma} %."]);
        }

        // Niveles: ordenados, sin huecos ni cruces, cubriendo toda la escala.
        $niveles = collect($datos['niveles'])->sortBy('nota_min')->values();
        $errores = [];
        foreach ($niveles as $i => $n) {
            if ($n['nota_max'] < $n['nota_min']) {
                $errores[] = "En el nivel \"{$n['nombre']}\" la nota hasta es menor que la nota desde.";
            }
            if ($i > 0) {
                $previo = $niveles[$i - 1];
                if ($n['nota_min'] <= $previo['nota_max']) {
                    $errores[] = "Los niveles \"{$previo['nombre']}\" y \"{$n['nombre']}\" se cruzan.";
                } elseif ($n['nota_min'] - $previo['nota_max'] > 1) {
                    $errores[] = "Hay un hueco entre los niveles \"{$previo['nombre']}\" y \"{$n['nombre']}\".";
                }
            }
        }
        if ($niveles->first()['nota_min'] != $datos['escala_min'] || $niveles->last()['nota_max'] != $datos['escala_max']) {
            $errores[] = "Los niveles deben cubrir toda la escala, de {$datos['escala_min']} a {$datos['escala_max']}.";
        }
        if ($errores) {
            throw ValidationException::withMessages(['niveles' => implode(' ', $errores)]);
        }
        $datos['niveles'] = $niveles->all();

        return $datos;
    }

    /** Reemplaza criterios y niveles (los anteriores pasan a borrado logico). */
    private function sincronizar(Rubrica $rubrica, array $datos): void
    {
        $rubrica->criterios()->get()->each->delete();
        foreach ($datos['criterios'] as $i => $c) {
            $rubrica->criterios()->create(['nombre' => trim($c['nombre']), 'descripcion' => $c['descripcion'] ?? null, 'peso' => $c['peso'], 'orden' => $i + 1]);
        }
        $rubrica->niveles()->get()->each->delete();
        foreach ($datos['niveles'] as $i => $n) {
            $rubrica->niveles()->create(['nombre' => trim($n['nombre']), 'nota_min' => $n['nota_min'], 'nota_max' => $n['nota_max'], 'orden' => $i + 1]);
        }
    }

    private function marcarPredeterminada(Rubrica $rubrica, bool $marcar): void
    {
        if (! $marcar || $rubrica->es_predeterminada) {
            return;
        }
        Rubrica::where('id', '!=', $rubrica->id)->where('es_predeterminada', true)->get()->each->update(['es_predeterminada' => false]);
        $rubrica->update(['es_predeterminada' => true, 'activo' => true]);
    }

    private function resumen(Rubrica $rubrica): array
    {
        return [
            'criterios' => $rubrica->criterios->map(fn ($c) => $c->nombre.' '.$c->peso.'%')->all(),
            'niveles' => $rubrica->niveles->map(fn ($n) => $n->nombre.' '.$n->nota_min.'-'.$n->nota_max)->all(),
        ];
    }

    private function formato(Rubrica $r): array
    {
        return [
            'id' => $r->id,
            'nombre' => $r->nombre,
            'descripcion' => $r->descripcion,
            'escala_min' => $r->escala_min,
            'escala_max' => $r->escala_max,
            'es_predeterminada' => $r->es_predeterminada,
            'activo' => $r->activo,
            'proyectos_count' => Proyecto::where('rubrica_id', $r->id)->count(),
            'criterios' => $r->criterios->map(fn ($c) => $c->only(['id', 'nombre', 'descripcion', 'peso']))->values(),
            'niveles' => $r->niveles->map(fn ($n) => $n->only(['id', 'nombre', 'nota_min', 'nota_max']))->values(),
        ];
    }
}
