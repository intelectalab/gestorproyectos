<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\InformeHito;
use App\Models\Proyecto;
use App\Models\ProyectoFase;
use App\Services\AccesoProyectos;
use App\Services\FlujoEntregables;
use App\Services\HtmlSeguro;
use App\Services\InformesHito;
use App\Services\ModulosOpcionales;
use App\Services\Notificador;
use App\Services\RolProyecto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Informe de hito de la fase (F7): lo redacta y presenta un consultor, lo observa el
 * jefe principal y es la compuerta para aprobar la fase (cumplimiento >= umbral).
 * Un informe por fase y ciclo: si la fase se reabre, el nuevo ciclo tiene su propio informe.
 */
class InformeHitoController extends Controller
{
    public function show(Request $request, ProyectoFase $fase): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $fase->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        $ciclo = $request->filled('ciclo') ? $request->integer('ciclo') : $fase->ciclo_actual;

        $informe = InformeHito::with(['indicadores.indicador:id,nombre,unidad', 'presentador:id,nombres,apellidos', 'revisor:id,nombres,apellidos'])
            ->where('proyecto_fase_id', $fase->id)->where('ciclo', $ciclo)->first();
        // Mientras no se presenta, los indicadores se muestran con su valor de hoy.
        $indicadores = $informe && in_array($informe->estado, ['presentado', 'aprobado'], true)
            ? $informe->indicadores->map(fn ($f) => [
                'indicador_id' => $f->indicador_id, 'nombre' => $f->indicador?->nombre, 'unidad' => $f->indicador?->unidad,
                'linea_base' => $f->linea_base, 'meta' => $f->meta, 'logrado' => $f->logrado, 'cumplimiento' => $f->cumplimiento, 'comentario' => $f->comentario,
            ])->values()
            : InformesHito::vistaPrevia($fase, $informe);

        $ctx = RolProyecto::contexto($proyecto, $usuario, 'entregables');
        $editable = $this->puedeRedactar($proyecto, $fase, $ciclo, $ctx) && (! $informe || in_array($informe->estado, ['borrador', 'observado'], true));

        return response()->json([
            'informe' => $informe ? [
                'id' => $informe->id,
                'estado' => $informe->estado,
                'estado_nombre' => InformeHito::ESTADOS[$informe->estado],
                'analisis' => $informe->analisis,
                'cumplimiento' => $informe->cumplimiento,
                'trl_alcanzado' => $informe->trl_alcanzado,
                'presentado_por' => $informe->presentador?->nombre_completo,
                'presentado_at' => $informe->presentado_at?->format('Y-m-d H:i:s'),
                'revisado_por' => $informe->revisor?->nombre_completo,
                'revisado_at' => $informe->revisado_at?->format('Y-m-d H:i:s'),
                'comentario_revision' => $informe->comentario_revision,
            ] : null,
            'indicadores' => $indicadores,
            'cumplimiento_estimado' => InformesHito::promedio(collect($indicadores)->pluck('cumplimiento')),
            'ciclo' => $ciclo,
            'umbral' => InformesHito::umbral(),
            'exigido' => InformesHito::exigido(),
            'trl' => ModulosOpcionales::activo('trl'),
            'permisos' => [
                'editar' => $editable,
                'presentar' => $editable,
                'observar' => $informe?->estado === 'presentado' && $ctx['aprueba'] && $fase->esActiva() && $ciclo === $fase->ciclo_actual
                    && $proyecto->estado === 'en_ejecucion',
            ],
        ]);
    }

    /** Guarda el borrador: analisis, TRL alcanzado y comentario por indicador. */
    public function update(Request $request, ProyectoFase $fase): JsonResponse
    {
        $informe = $this->informeEditable($request, $fase);
        $datos = $this->validar($request);
        DB::transaction(function () use ($informe, $datos) {
            $informe->fill(['analisis' => $datos['analisis'], 'trl_alcanzado' => $datos['trl_alcanzado']]);
            $informe->save();
            InformesHito::guardarComentarios($informe, $datos['comentarios']);
        });

        return response()->json(['message' => 'Borrador del informe guardado.']);
    }

    /** Presenta el informe: copia meta y valor logrado de cada indicador y calcula el cumplimiento. */
    public function presentar(Request $request, ProyectoFase $fase): JsonResponse
    {
        $informe = $this->informeEditable($request, $fase);
        $datos = $this->validar($request);
        if (HtmlSeguro::estaVacio($datos['analisis'] ?? '')) {
            abort(422, 'Escriba el análisis del avance de la fase antes de presentar el informe.');
        }

        DB::transaction(function () use ($informe, $datos, $request) {
            $informe->fill([
                'analisis' => $datos['analisis'],
                'trl_alcanzado' => $datos['trl_alcanzado'],
                'estado' => 'presentado',
                'presentado_por' => $request->user()->id,
                'presentado_at' => now(),
            ]);
            $informe->save();
            InformesHito::fijarIndicadores($informe, $datos['comentarios']);
        });

        $proyecto = $fase->proyecto;
        $cumple = InformesHito::textoCumplimiento($informe->fresh());
        Notificador::enviar(Notificador::equipo($proyecto, 'jefe'), 'hito_presentado',
            'Se presentó el '.mb_strtolower(etiqueta('termino.informe_hito')).' de "'.$fase->nombre.'" en '.$proyecto->codigo, $cumple,
            '/proyectos/'.$proyecto->id.'?pestana=fases', $proyecto);

        return response()->json(['message' => ucfirst(mb_strtolower(etiqueta('termino.informe_hito'))).' presentado. '.$cumple]);
    }

    /** El jefe principal lo devuelve con observaciones (el consultor corrige y vuelve a presentar). */
    public function observar(Request $request, ProyectoFase $fase): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $fase->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        if (! FlujoEntregables::esJefePrincipal($proyecto, $usuario)) {
            abort(403, 'Solo el '.mb_strtolower(etiqueta('cargo.jefe_principal')).' puede observar el informe de hito.');
        }
        RolProyecto::exigirSinConflicto($proyecto, $usuario);
        $informe = InformeHito::where('proyecto_fase_id', $fase->id)->where('ciclo', $fase->ciclo_actual)->first();
        if ($informe?->estado !== 'presentado') {
            abort(422, 'Solo se observa un informe presentado.');
        }
        $datos = $request->validate(['comentario' => ['required', 'string', 'min:10', 'max:2000']],
            ['comentario.required' => 'Indique qué debe corregirse.', 'comentario.min' => 'Explique la observación en al menos 10 caracteres.'],
            ['comentario' => 'observación']);

        $informe->update(['estado' => 'observado', 'revisado_por' => $usuario->id, 'revisado_at' => now(), 'comentario_revision' => $datos['comentario']]);
        Notificador::enviar(Notificador::equipo($proyecto, 'consultor'), 'hito_observado',
            'Observaron el '.mb_strtolower(etiqueta('termino.informe_hito')).' de "'.$fase->nombre.'" en '.$proyecto->codigo, $datos['comentario'],
            '/proyectos/'.$proyecto->id.'?pestana=fases', $proyecto);

        return response()->json(['message' => 'Informe observado. Se avisó al equipo para que lo corrija.']);
    }

    /** Informe del ciclo actual (lo crea en borrador si no existe) si el usuario puede redactarlo. */
    private function informeEditable(Request $request, ProyectoFase $fase): InformeHito
    {
        $usuario = $request->user();
        $proyecto = $fase->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = RolProyecto::contexto($proyecto, $usuario, 'entregables');
        if (! $this->puedeRedactar($proyecto, $fase, $fase->ciclo_actual, $ctx)) {
            abort(403, $proyecto->estado !== 'en_ejecucion' || ! $fase->esActiva()
                ? 'Solo se redacta el informe de la fase en curso de un proyecto en ejecución.'
                : 'El informe de hito lo redacta y presenta un '.mb_strtolower(etiqueta('rol.consultor')).' del proyecto.');
        }

        $informe = InformeHito::firstOrCreate(['proyecto_fase_id' => $fase->id, 'ciclo' => $fase->ciclo_actual], ['estado' => 'borrador']);
        if (! in_array($informe->estado, ['borrador', 'observado'], true)) {
            abort(422, 'El informe ya fue '.mb_strtolower(InformeHito::ESTADOS[$informe->estado]).'. Si hay que corregirlo, el '
                .mb_strtolower(etiqueta('cargo.jefe_principal')).' debe observarlo primero.');
        }

        return $informe;
    }

    private function puedeRedactar(Proyecto $proyecto, ProyectoFase $fase, int $ciclo, array $ctx): bool
    {
        return $ctx['es_consultor'] && $proyecto->estado === 'en_ejecucion' && $fase->esActiva() && $ciclo === $fase->ciclo_actual;
    }

    private function validar(Request $request): array
    {
        $trl = ModulosOpcionales::activo('trl');
        $datos = $request->validate([
            'analisis' => ['nullable', 'string', 'max:60000'],
            'trl_alcanzado' => [$trl ? 'nullable' : 'prohibited', 'integer', 'between:1,9'],
            'comentarios' => ['nullable', 'array'],
            'comentarios.*' => ['nullable', 'string', 'max:255'],
        ], ['trl_alcanzado.between' => 'El TRL va de 1 a 9.', 'comentarios.*.max' => 'Cada comentario de indicador admite hasta 255 caracteres.'],
            ['analisis' => 'análisis']);

        $limpio = HtmlSeguro::limpiar($datos['analisis'] ?? '');

        return [
            'analisis' => HtmlSeguro::estaVacio($limpio) ? null : $limpio,
            'trl_alcanzado' => $trl ? ($datos['trl_alcanzado'] ?? null) : null,
            'comentarios' => collect($datos['comentarios'] ?? [])->mapWithKeys(fn ($v, $k) => [(int) $k => $v ?: null])->all(),
        ];
    }
}
