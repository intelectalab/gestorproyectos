<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Archivo;
use App\Models\Indicador;
use App\Models\IndicadorMedicion;
use App\Models\Proyecto;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Archivos;
use App\Services\RolProyecto;
use App\Traits\ValidaUnicidad;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Indicadores del proyecto y sus mediciones.
 *  - Administrador y jefe: definen los indicadores (linea base, meta, medio de verificacion).
 *  - Jefe y consultor: registran mediciones con su evidencia.
 */
class IndicadorController extends Controller
{
    use ValidaUnicidad;

    private const EXTENSIONES = 'pdf,doc,docx,xls,xlsx,ppt,pptx,zip,jpg,jpeg,png,csv,txt';

    public function index(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = RolProyecto::contexto($proyecto, $usuario, 'proyectos');

        $indicadores = $proyecto->indicadores()->with(['fase:id,orden,nombre', 'mediciones.autor:id,nombres,apellidos', 'mediciones.evidencias.autor:id,nombres,apellidos'])
            ->orderBy('orden')->orderBy('id')->get();
        $mide = $proyecto->estado === 'en_ejecucion' && ($ctx['es_jefe'] || $ctx['es_consultor']);
        $gestiona = $ctx['gestiona'] && in_array($proyecto->estado, ['borrador', 'en_ejecucion'], true);

        return response()->json([
            'indicadores' => $indicadores->map(function (Indicador $i) use ($usuario, $ctx, $mide) {
                $ultima = $i->mediciones->first();

                return [
                    'id' => $i->id,
                    'nombre' => $i->nombre,
                    'unidad' => $i->unidad,
                    'linea_base' => $i->linea_base,
                    'meta' => $i->meta,
                    'fecha_meta' => $i->fecha_meta?->format('Y-m-d'),
                    'medio_verificacion' => $i->medio_verificacion,
                    'proyecto_fase_id' => $i->proyecto_fase_id,
                    'fase' => $i->fase ? $i->fase->orden.'. '.$i->fase->nombre : null,
                    'orden' => $i->orden,
                    'valor_actual' => $ultima?->valor,
                    'fecha_actual' => $ultima?->fecha?->format('Y-m-d'),
                    'cumplimiento' => $i->cumplimiento($ultima?->valor),
                    'mediciones' => $i->mediciones->map(fn (IndicadorMedicion $m) => [
                        'id' => $m->id,
                        'fecha' => $m->fecha->format('Y-m-d'),
                        'valor' => $m->valor,
                        'comentario' => $m->comentario,
                        'autor' => $m->autor?->nombre_completo,
                        'registrado_at' => $m->created_at?->format('Y-m-d H:i:s'),
                        'evidencias' => $m->evidencias->map(fn ($a) => $a->resumen())->values(),
                        'puede_eliminar' => $mide && ($ctx['gestiona'] || $m->created_by === $usuario->id),
                    ])->values(),
                ];
            })->values(),
            // Fases para indicar cual informe de hito mide cada indicador.
            'fases' => $proyecto->fases()->orderBy('orden')->get(['id', 'orden', 'nombre'])->map(fn ($f) => ['id' => $f->id, 'nombre' => $f->orden.'. '.$f->nombre])->values(),
            'permisos' => ['gestionar' => $gestiona, 'medir' => $mide, 'rol' => $ctx['rol']],
        ]);
    }

    public function store(Request $request, Proyecto $proyecto): JsonResponse
    {
        $this->exigirGestion($proyecto, $request->user());
        $datos = $this->validar($request, $proyecto);
        $indicador = $proyecto->indicadores()->create($datos);

        return response()->json(['message' => 'Indicador "'.$indicador->nombre.'" agregado.', 'indicador' => ['id' => $indicador->id]], 201);
    }

    public function update(Request $request, Indicador $indicador): JsonResponse
    {
        $proyecto = $indicador->proyecto;
        $this->exigirGestion($proyecto, $request->user());
        $indicador->update($this->validar($request, $proyecto, $indicador));

        return response()->json(['message' => 'Indicador actualizado.']);
    }

    public function destroy(Request $request, Indicador $indicador): JsonResponse
    {
        $this->exigirGestion($indicador->proyecto, $request->user());
        $indicador->delete();

        return response()->json(['message' => 'El indicador se envió a la Papelera.']);
    }

    public function medir(Request $request, Indicador $indicador): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $indicador->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = RolProyecto::contexto($proyecto, $usuario, 'proyectos');
        RolProyecto::exigirEstado($proyecto, ['en_ejecucion'], 'no se pueden registrar mediciones.');
        if (! $ctx['es_jefe'] && ! $ctx['es_consultor']) {
            abort(403, 'Solo el equipo del proyecto registra mediciones de sus indicadores.');
        }

        $datos = $request->validate([
            'fecha' => ['required', 'date', 'before_or_equal:today'],
            'valor' => ['required', 'numeric', 'between:-9999999999,9999999999'],
            'comentario' => ['nullable', 'string', 'max:500'],
            'evidencias' => ['nullable', 'array', 'max:5'],
            'evidencias.*' => ['bail', 'file', 'mimes:'.self::EXTENSIONES, 'max:25600'],
        ], [
            'fecha.before_or_equal' => 'La fecha de la medición no puede ser futura.',
            'evidencias.max' => 'Puede adjuntar hasta 5 archivos de evidencia.',
            'evidencias.*.uploaded' => 'El servidor rechazó un archivo: supera el tamaño máximo que acepta ('.Archivos::limiteServidor().').',
            'evidencias.*.mimes' => 'Tipo de archivo no permitido. Use PDF, Word, Excel, PowerPoint, ZIP, CSV, TXT o imagen (JPG, PNG).',
            'evidencias.*.max' => 'Cada archivo puede pesar hasta 25 MB.',
        ], ['fecha' => 'fecha', 'valor' => 'valor', 'comentario' => 'comentario']);

        $medicion = DB::transaction(function () use ($indicador, $datos, $request, $proyecto) {
            $medicion = $indicador->mediciones()->create(collect($datos)->only(['fecha', 'valor', 'comentario'])->all());
            foreach ($request->file('evidencias', []) as $archivo) {
                Archivos::guardar($archivo, $medicion, 'evidencia', "proyectos/{$proyecto->id}/indicadores/{$indicador->id}");
            }

            return $medicion;
        });

        $cumplimiento = $indicador->cumplimiento($indicador->ultimaMedicion()->value('valor'));

        return response()->json(['message' => 'Medición registrada'.($cumplimiento !== null ? ": cumplimiento de la meta {$cumplimiento} %." : '.'), 'medicion' => ['id' => $medicion->id]], 201);
    }

    public function eliminarMedicion(Request $request, IndicadorMedicion $medicion): JsonResponse
    {
        $usuario = $request->user();
        $this->exigirIndicadorActivo($medicion);
        $proyecto = $medicion->indicador->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = RolProyecto::contexto($proyecto, $usuario, 'proyectos');
        RolProyecto::exigirEstado($proyecto, ['en_ejecucion'], 'sus mediciones ya no se pueden cambiar.');
        if (! $ctx['gestiona'] && $medicion->created_by !== $usuario->id) {
            abort(403, 'Solo quien registró la medición o el '.mb_strtolower(etiqueta('rol.jefe')).' puede eliminarla.');
        }
        $medicion->delete();

        return response()->json(['message' => 'La medición se envió a la Papelera.']);
    }

    public function descargarEvidencia(Request $request, IndicadorMedicion $medicion, Archivo $archivo): BinaryFileResponse
    {
        $this->exigirIndicadorActivo($medicion);
        $indicador = $medicion->indicador;
        AccesoProyectos::verificar($indicador->proyecto, $request->user());
        if ($archivo->archivable_type !== IndicadorMedicion::class || $archivo->archivable_id !== $medicion->id) {
            abort(404, 'El archivo no pertenece a esta medición.');
        }

        return Archivos::descargar($archivo, pathinfo($archivo->nombre_original, PATHINFO_FILENAME).' - '.$indicador->proyecto->codigo.' - '.$medicion->fecha->format('d-m-Y'));
    }

    // ------------------------------------------------------------------

    /** Las mediciones de un indicador que esta en la Papelera no se tocan ni se descargan. */
    private function exigirIndicadorActivo(IndicadorMedicion $medicion): void
    {
        if (! $medicion->indicador || $medicion->indicador->trashed()) {
            abort(404, 'El indicador de esta medición está en la Papelera. Restáurelo para trabajar con sus mediciones.');
        }
    }

    private function exigirGestion(Proyecto $proyecto, User $usuario): void
    {
        AccesoProyectos::verificar($proyecto, $usuario);
        if (! RolProyecto::contexto($proyecto, $usuario, 'proyectos')['gestiona']) {
            abort(403, 'Solo el administrador o un '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto puede definir sus indicadores.');
        }
        RolProyecto::exigirEstado($proyecto, ['borrador', 'en_ejecucion'], 'sus indicadores ya no se pueden cambiar.');
    }

    private function validar(Request $request, Proyecto $proyecto, ?Indicador $indicador = null): array
    {
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'min:5', 'max:200'],
            'unidad' => ['required', 'string', 'max:40'],
            'linea_base' => ['required', 'numeric', 'between:-9999999999,9999999999'],
            'meta' => ['required', 'numeric', 'between:-9999999999,9999999999'],
            'fecha_meta' => ['nullable', 'date'],
            'medio_verificacion' => ['nullable', 'string', 'max:200'],
            'proyecto_fase_id' => ['nullable', 'integer', Rule::exists('proyecto_fases', 'id')->where('proyecto_id', $proyecto->id)],
            'orden' => ['nullable', 'integer', 'min:0', 'max:999'],
        ], ['proyecto_fase_id.exists' => 'La fase elegida no es de este proyecto.'], [
            'nombre' => 'nombre del indicador', 'unidad' => 'unidad de medida', 'linea_base' => 'línea base', 'meta' => 'meta',
            'fecha_meta' => 'fecha de la meta', 'medio_verificacion' => 'medio de verificación',
        ]);

        $this->validarUnicos(Indicador::class, ['nombre' => [
            'condiciones' => ['proyecto_id' => $proyecto->id, 'nombre' => $datos['nombre']],
            'nombre' => 'nombre en este proyecto',
        ]], 'indicadores', 'un indicador', $indicador?->id);

        $datos['orden'] ??= $indicador?->orden ?? (int) $proyecto->indicadores()->max('orden') + 1;

        return $datos;
    }
}
