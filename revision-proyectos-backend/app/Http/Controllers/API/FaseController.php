<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Catalogo;
use App\Models\Fase;
use App\Models\FaseEntregableBase;
use App\Models\TipoProyecto;
use App\Services\ModulosOpcionales;
use App\Traits\ValidaUnicidad;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Tipos de proyecto y su plantilla de fases. Los cambios se aplican a los proyectos
 * nuevos y a las fases que empiecen despues; los proyectos guardan su propia copia.
 * Las fases de una plantilla no se eliminan (se pueden agregar); un tipo que ya no se
 * usa se desactiva o se envia a la Papelera si ningun proyecto lo usa.
 */
class FaseController extends Controller
{
    use ValidaUnicidad;

    private const MAX_FASES = 10;

    public function index(Request $request): JsonResponse
    {
        $tipos = TipoProyecto::withCount(['fases', 'proyectos'])->orderBy('orden')->orderBy('nombre')->get();
        $elegido = $tipos->firstWhere('id', $request->integer('tipo_proyecto_id')) ?? $tipos->first();
        $catalogo = Catalogo::where('codigo', 'tipos_entregable')->first();

        return response()->json([
            'tipos' => $tipos->map(fn (TipoProyecto $t) => $this->formatoTipo($t))->values(),
            'tipo_proyecto_id' => $elegido?->id,
            'fases' => $elegido ? $this->fasesDe($elegido) : [],
            'tipos_entregable' => $catalogo?->items()->where('activo', true)->orderBy('orden')->get(['id', 'nombre']) ?? [],
            'etica_activa' => ModulosOpcionales::activo('etica'),
        ]);
    }

    public function update(Request $request, TipoProyecto $tipo): JsonResponse
    {
        $catalogo = Catalogo::where('codigo', 'tipos_entregable')->value('id');
        $existentes = $tipo->fases()->pluck('id');

        $datos = $request->validate([
            'fases' => ['required', 'array', 'min:2', 'max:'.self::MAX_FASES],
            'fases.*.id' => ['nullable', 'integer', Rule::in($existentes->all())],
            'fases.*.nombre' => ['required', 'string', 'max:100'],
            'fases.*.descripcion' => ['nullable', 'string', 'max:255'],
            'fases.*.peso' => ['required', 'numeric', 'min:1', 'max:100'],
            'fases.*.entregables' => ['present', 'array', 'max:15'],
            'fases.*.entregables.*.id' => ['nullable', 'integer'],
            'fases.*.entregables.*.nombre' => ['required', 'string', 'max:150'],
            'fases.*.entregables.*.tipo_entregable_id' => ['nullable', 'integer', Rule::exists('catalogo_items', 'id')->where('catalogo_id', $catalogo)->whereNull('deleted_at')],
            'fases.*.entregables.*.obligatorio' => ['required', 'boolean'],
            'fases.*.entregables.*.solo_si_etica' => ['nullable', 'boolean'],
            'fases.*.entregables.*.requiere_conformidad' => ['nullable', 'boolean'],
        ], [
            'fases.min' => 'La plantilla debe tener al menos 2 fases.',
            'fases.max' => 'La plantilla puede tener como máximo '.self::MAX_FASES.' fases.',
            'fases.*.id.in' => 'Una de las fases no pertenece a este tipo de proyecto.',
            'fases.*.nombre.required' => 'Cada fase debe tener nombre.',
            'fases.*.peso.min' => 'El peso de cada fase debe ser al menos 1 %.',
            'fases.*.entregables.*.nombre.required' => 'Cada entregable debe tener nombre.',
            'fases.*.entregables.*.tipo_entregable_id.exists' => 'Uno de los tipos de entregable no existe o fue eliminado.',
        ], ['fases.*.peso' => 'peso']);

        $recibidas = collect($datos['fases'])->pluck('id')->filter();
        if ($existentes->diff($recibidas)->isNotEmpty()) {
            throw ValidationException::withMessages(['fases' => 'Las fases de una plantilla no se pueden quitar: los proyectos guardan su origen. Si el tipo ya no sirve, desactívelo y cree otro.']);
        }
        $suma = round(collect($datos['fases'])->sum('peso'), 2);
        if (abs($suma - 100) > 0.001) {
            throw ValidationException::withMessages(['fases' => "Los pesos de las fases deben sumar 100 %. Ahora suman {$suma} %."]);
        }

        DB::transaction(function () use ($datos, $tipo) {
            $siguienteOrden = (int) $tipo->fases()->max('orden');
            foreach ($datos['fases'] as $f) {
                $valores = ['nombre' => trim($f['nombre']), 'descripcion' => $f['descripcion'] ?? null, 'peso' => $f['peso']];
                // Las fases nuevas se agregan al final; las existentes conservan su orden.
                $fase = ! empty($f['id'])
                    ? tap(Fase::find($f['id']))->update($valores)
                    : Fase::create([...$valores, 'tipo_proyecto_id' => $tipo->id, 'orden' => ++$siguienteOrden]);

                $recibidos = collect($f['entregables'])->pluck('id')->filter()->all();
                $fase->entregables()->whereNotIn('id', $recibidos)->get()->each->delete();

                foreach ($f['entregables'] as $i => $e) {
                    $valoresEntregable = [
                        'nombre' => trim($e['nombre']),
                        'tipo_entregable_id' => $e['tipo_entregable_id'] ?? null,
                        'obligatorio' => $e['obligatorio'],
                        'requiere_conformidad' => (bool) ($e['requiere_conformidad'] ?? false),
                        'solo_si_etica' => (bool) ($e['solo_si_etica'] ?? false),
                        'orden' => $i + 1,
                    ];
                    $existente = ! empty($e['id']) ? FaseEntregableBase::where('fase_id', $fase->id)->find($e['id']) : null;
                    $existente ? $existente->update($valoresEntregable) : $fase->entregables()->create($valoresEntregable);
                }
            }
        });

        return response()->json([
            'message' => 'Plantilla de "'.$tipo->nombre.'" guardada. Se aplicará a los proyectos nuevos y a las fases que empiecen desde ahora; las fases en curso conservan sus entregables.',
            'fases' => $this->fasesDe($tipo->fresh()),
        ]);
    }

    /** Nuevo tipo: copia la plantilla de otro tipo o crea N fases con pesos repartidos. */
    public function storeTipo(Request $request): JsonResponse
    {
        $datos = $this->validarTipo($request);
        $extra = $request->validate([
            'copiar_de' => ['nullable', 'integer', Rule::exists('tipos_proyecto', 'id')->whereNull('deleted_at')],
            'numero_fases' => ['required_without:copiar_de', 'nullable', 'integer', 'min:2', 'max:'.self::MAX_FASES],
        ], ['numero_fases.required_without' => 'Indique cuántas fases tendrá o elija un tipo para copiar su plantilla.'], ['numero_fases' => 'número de fases']);

        $tipo = DB::transaction(function () use ($datos, $extra) {
            $tipo = TipoProyecto::create([...$datos, 'orden' => (int) TipoProyecto::max('orden') + 1]);

            if (! empty($extra['copiar_de'])) {
                foreach (TipoProyecto::find($extra['copiar_de'])->fases()->with('entregables')->get() as $origen) {
                    $fase = Fase::create(['tipo_proyecto_id' => $tipo->id, ...$origen->only(['orden', 'nombre', 'descripcion', 'peso'])]);
                    foreach ($origen->entregables as $e) {
                        $fase->entregables()->create($e->only(['nombre', 'tipo_entregable_id', 'obligatorio', 'requiere_conformidad', 'solo_si_etica', 'orden']));
                    }
                }
            } else {
                $n = (int) $extra['numero_fases'];
                $base = floor(100 / $n * 100) / 100;
                foreach (range(1, $n) as $orden) {
                    // La ultima fase completa el 100 %.
                    $peso = $orden === $n ? round(100 - $base * ($n - 1), 2) : $base;
                    Fase::create(['tipo_proyecto_id' => $tipo->id, 'orden' => $orden, 'nombre' => 'Fase '.$orden, 'peso' => $peso]);
                }
            }

            return $tipo;
        });

        return response()->json([
            'message' => 'Tipo de proyecto "'.$tipo->nombre.'" creado. Revise sus fases, pesos y entregables.',
            'tipo' => $this->formatoTipo($tipo->loadCount(['fases', 'proyectos'])),
        ], 201);
    }

    public function updateTipo(Request $request, TipoProyecto $tipo): JsonResponse
    {
        $datos = $this->validarTipo($request, $tipo);
        if (array_key_exists('activo', $datos) && ! $datos['activo'] && TipoProyecto::where('activo', true)->where('id', '!=', $tipo->id)->doesntExist()) {
            throw ValidationException::withMessages(['activo' => 'Debe quedar al menos un tipo de proyecto activo.']);
        }
        $tipo->update($datos);

        return response()->json([
            'message' => 'Tipo de proyecto guardado.',
            'tipo' => $this->formatoTipo($tipo->loadCount(['fases', 'proyectos'])),
        ]);
    }

    public function destroyTipo(TipoProyecto $tipo): JsonResponse
    {
        $usados = $tipo->proyectos()->withTrashed()->count();
        if ($usados > 0) {
            abort(422, "El tipo \"{$tipo->nombre}\" lo usan {$usados} proyecto(s). Desactívelo para que no se ofrezca en proyectos nuevos.");
        }
        if (TipoProyecto::where('id', '!=', $tipo->id)->doesntExist()) {
            abort(422, 'Debe quedar al menos un tipo de proyecto.');
        }
        $tipo->delete();

        return response()->json(['message' => 'El tipo "'.$tipo->nombre.'" se envió a la Papelera.']);
    }

    private function validarTipo(Request $request, ?TipoProyecto $tipo = null): array
    {
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'min:3', 'max:120'],
            'descripcion' => ['nullable', 'string', 'max:255'],
            'activo' => ['nullable', 'boolean'],
        ], [], ['nombre' => 'nombre del tipo', 'descripcion' => 'descripción']);
        $datos['nombre'] = trim($datos['nombre']);

        $this->validarUnicos(TipoProyecto::class, [
            'nombre' => ['condiciones' => ['nombre' => $datos['nombre']], 'nombre' => 'nombre del tipo'],
        ], 'tipos_proyecto', 'un tipo de proyecto', $tipo?->id);

        return array_filter($datos, fn ($v) => $v !== null);
    }

    private function formatoTipo(TipoProyecto $t): array
    {
        return [
            'id' => $t->id,
            'nombre' => $t->nombre,
            'descripcion' => $t->descripcion,
            'activo' => $t->activo,
            'fases_count' => $t->fases_count ?? $t->fases()->count(),
            'proyectos_count' => $t->proyectos_count ?? $t->proyectos()->count(),
        ];
    }

    private function fasesDe(TipoProyecto $tipo): array
    {
        return $tipo->fases()->with('entregables.tipo:id,nombre')->get()->map(fn (Fase $fase) => [
            'id' => $fase->id,
            'orden' => $fase->orden,
            'nombre' => $fase->nombre,
            'descripcion' => $fase->descripcion,
            'peso' => $fase->peso,
            'entregables' => $fase->entregables->map(fn ($e) => [
                'id' => $e->id,
                'nombre' => $e->nombre,
                'tipo_entregable_id' => $e->tipo_entregable_id,
                'tipo' => $e->tipo?->nombre,
                'obligatorio' => $e->obligatorio,
                'requiere_conformidad' => $e->requiere_conformidad,
                'solo_si_etica' => $e->solo_si_etica,
            ])->values(),
        ])->values()->all();
    }
}
