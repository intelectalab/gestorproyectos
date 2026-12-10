<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Catalogo;
use App\Models\CatalogoItem;
use App\Traits\ValidaUnicidad;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class CatalogoController extends Controller
{
    use ValidaUnicidad;

    public function index(): JsonResponse
    {
        $catalogos = Catalogo::withCount([
            'items',
            'items as activos_count' => fn ($q) => $q->where('activo', true),
        ])->orderBy('orden')->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'codigo' => $c->codigo,
                'nombre' => $c->nombre,
                'descripcion' => $c->descripcion,
                'items_count' => $c->items_count,
                'activos_count' => $c->activos_count,
            ]);

        return response()->json(['catalogos' => $catalogos]);
    }

    public function items(Catalogo $catalogo): JsonResponse
    {
        $usos = $this->conteoUso($catalogo->codigo, false);

        $items = $catalogo->items()->orderBy('orden')->orderBy('nombre')->get()
            ->map(fn (CatalogoItem $i) => $this->formato($i, $usos[$i->id] ?? 0));

        return response()->json(['catalogo' => $catalogo->only(['id', 'codigo', 'nombre', 'descripcion']), 'items' => $items]);
    }

    /** Elementos activos de varios catalogos para los selectores: ?codigos=tipos_entidad,sectores */
    public function opciones(Request $request): JsonResponse
    {
        $codigos = array_filter(explode(',', (string) $request->input('codigos')));

        $resultado = Catalogo::whereIn('codigo', $codigos)
            ->with(['items' => fn ($q) => $q->where('activo', true)->orderBy('orden')->orderBy('nombre')])
            ->get()
            ->mapWithKeys(fn ($c) => [$c->codigo => $c->items->map(fn ($i) => ['id' => $i->id, 'nombre' => $i->nombre])->values()]);

        return response()->json($resultado);
    }

    public function store(Request $request, Catalogo $catalogo): JsonResponse
    {
        $datos = $this->validar($request);
        $this->validarUnicos(CatalogoItem::class, [
            'nombre' => ['condiciones' => ['catalogo_id' => $catalogo->id, 'nombre' => $datos['nombre']], 'nombre' => 'nombre en este catálogo'],
        ], 'catalogo_items', 'un elemento');

        $item = $catalogo->items()->create([
            ...$datos,
            'orden' => $datos['orden'] ?? ((int) $catalogo->items()->withTrashed()->max('orden') + 1),
        ]);

        return response()->json(['message' => 'Elemento agregado al catálogo.', 'item' => $this->formato($item, 0)], 201);
    }

    public function update(Request $request, CatalogoItem $item): JsonResponse
    {
        $datos = $this->validar($request);
        $this->validarUnicos(CatalogoItem::class, [
            'nombre' => ['condiciones' => ['catalogo_id' => $item->catalogo_id, 'nombre' => $datos['nombre']], 'nombre' => 'nombre en este catálogo'],
        ], 'catalogo_items', 'un elemento', $item->id);

        $item->update([...$datos, 'orden' => $datos['orden'] ?? $item->orden]);

        return response()->json([
            'message' => 'Elemento actualizado. Los registros que ya lo usan muestran el nuevo nombre.',
            'item' => $this->formato($item, $this->conteoUso($item->catalogo->codigo, false)[$item->id] ?? 0),
        ]);
    }

    public function destroy(CatalogoItem $item): JsonResponse
    {
        $enUso = $this->conteoUso($item->catalogo->codigo, true)[$item->id] ?? 0;
        if ($enUso > 0) {
            abort(422, "No se puede enviar a la Papelera porque lo usan {$enUso} registro(s). Puede desactivarlo para que deje de aparecer en las opciones nuevas.");
        }

        $item->delete();

        return response()->json(['message' => 'El elemento se envió a la Papelera.']);
    }

    private function validar(Request $request): array
    {
        return $request->validate([
            'nombre' => ['required', 'string', 'max:120'],
            'orden' => ['nullable', 'integer', 'min:0', 'max:9999'],
            'activo' => ['required', 'boolean'],
        ], [], ['orden' => 'orden']);
    }

    /**
     * Cuantos registros usan cada elemento del catalogo: [item_id => total].
     * incluirPapelera = true cuenta tambien los registros eliminados (para bloquear el borrado).
     */
    private function conteoUso(string $codigo, bool $incluirPapelera): array
    {
        $totales = [];
        foreach (config("catalogos.uso.$codigo", []) as [$tabla, $columna]) {
            $consulta = DB::table($tabla)->whereNotNull($columna);
            if (! $incluirPapelera && Schema::hasColumn($tabla, 'deleted_at')) {
                $consulta->whereNull('deleted_at');
            }
            foreach ($consulta->selectRaw("$columna as item_id, count(*) as total")->groupBy($columna)->get() as $fila) {
                $totales[$fila->item_id] = ($totales[$fila->item_id] ?? 0) + $fila->total;
            }
        }

        return $totales;
    }

    private function formato(CatalogoItem $item, int $enUso): array
    {
        return [
            'id' => $item->id,
            'catalogo_id' => $item->catalogo_id,
            'nombre' => $item->nombre,
            'orden' => $item->orden,
            'activo' => $item->activo,
            'en_uso' => $enUso,
        ];
    }
}
