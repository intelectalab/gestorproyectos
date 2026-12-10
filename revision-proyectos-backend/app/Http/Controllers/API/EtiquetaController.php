<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Etiqueta;
use App\Services\Actividad;
use App\Services\Etiquetas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EtiquetaController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $etiquetas = Etiqueta::with('editor:id,nombres,apellidos')
            ->when($request->filled('grupo'), fn ($q) => $q->where('grupo', $request->input('grupo')))
            ->when($request->filled('q'), function ($q) use ($request) {
                $texto = '%'.trim($request->input('q')).'%';
                $q->where(fn ($w) => $w->where('singular', 'like', $texto)
                    ->orWhere('plural', 'like', $texto)
                    ->orWhere('singular_original', 'like', $texto)
                    ->orWhere('descripcion', 'like', $texto));
            })
            ->orderBy('grupo')->orderBy('orden')->get()
            ->map(fn (Etiqueta $e) => $this->formato($e));

        return response()->json([
            'etiquetas' => $etiquetas,
            'grupos' => Etiqueta::query()->distinct()->orderBy('grupo')->pluck('grupo'),
        ]);
    }

    public function update(Request $request, Etiqueta $etiqueta): JsonResponse
    {
        $datos = $request->validate([
            'singular' => ['required', 'string', 'max:120'],
            'plural' => ['nullable', 'string', 'max:120'],
            'genero' => ['required', Rule::in(['m', 'f'])],
        ], [
            'genero.in' => 'Seleccione masculino o femenino.',
        ], [
            'singular' => 'texto en singular',
            'plural' => 'texto en plural',
            'genero' => 'género',
        ]);

        return $this->guardar($request, $etiqueta, $datos, 'Editó la etiqueta');
    }

    public function restaurar(Request $request, Etiqueta $etiqueta): JsonResponse
    {
        return $this->guardar($request, $etiqueta, [
            'singular' => $etiqueta->singular_original,
            'plural' => $etiqueta->plural_original,
            'genero' => $etiqueta->genero_original,
        ], 'Restauró al valor original la etiqueta');
    }

    private function guardar(Request $request, Etiqueta $etiqueta, array $datos, string $texto): JsonResponse
    {
        $datos = array_map(fn ($v) => is_string($v) ? trim($v) : $v, $datos);
        $antes = $etiqueta->only(['singular', 'plural', 'genero']);

        $etiqueta->fill($datos);
        if (! $etiqueta->isDirty()) {
            return response()->json(['message' => 'No hay cambios que guardar.', 'etiqueta' => $this->formato($etiqueta)]);
        }

        $etiqueta->updated_by = $request->user()->id;
        $etiqueta->save();
        Etiquetas::limpiar();

        Actividad::registrar('etiquetas', 'editar', $texto.' "'.$etiqueta->clave.'"', $etiqueta,
            array_intersect_key($antes, $etiqueta->getChanges()),
            array_intersect_key($etiqueta->only(['singular', 'plural', 'genero']), $etiqueta->getChanges()));

        return response()->json([
            'message' => 'Etiqueta guardada. Los demás usuarios verán el cambio al recargar la página.',
            'etiqueta' => $this->formato($etiqueta->load('editor:id,nombres,apellidos')),
        ]);
    }

    private function formato(Etiqueta $e): array
    {
        return [
            'id' => $e->id,
            'clave' => $e->clave,
            'grupo' => $e->grupo,
            'singular' => $e->singular,
            'plural' => $e->plural,
            'genero' => $e->genero,
            'singular_original' => $e->singular_original,
            'plural_original' => $e->plural_original,
            'genero_original' => $e->genero_original,
            'modificada' => $e->singular !== $e->singular_original || $e->plural !== $e->plural_original || $e->genero !== $e->genero_original,
            'descripcion' => $e->descripcion,
            'editado_por' => $e->editor ? $e->editor->nombre_completo : null,
            'updated_at' => $e->updated_at?->format('Y-m-d H:i:s'),
        ];
    }
}
