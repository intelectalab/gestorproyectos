<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Constancia;
use App\Models\Entregable;
use App\Models\FaseCiclo;
use App\Models\Proyecto;
use App\Models\ProyectoFase;
use App\Services\AccesoProyectos;
use App\Services\Actividad;
use App\Services\AvanceProyecto;
use App\Services\Calificador;
use App\Services\Conformidades;
use App\Services\FlujoEntregables;
use App\Services\InformesHito;
use App\Services\Notificador;
use App\Services\RolProyecto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Aprobacion y reapertura de fases, y resumen de calificaciones del proyecto.
 *
 * Aprobar: solo el jefe principal, con todos los entregables obligatorios del
 * ciclo completados; la fase se califica con la rubrica del proyecto y la
 * siguiente pasa a "En curso". Aprobar la ultima culmina el proyecto.
 * Reabrir: el jefe principal o el administrador, solo la ultima fase
 * aprobada, con motivo. Se abre un nuevo ciclo con entregables nuevos.
 */
class FaseAprobacionController extends Controller
{
    public function aprobar(Request $request, ProyectoFase $fase): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $fase->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);

        if (AccesoProyectos::veTodos($usuario) || ! FlujoEntregables::esJefePrincipal($proyecto, $usuario)) {
            abort(403, 'Solo el '.mb_strtolower(etiqueta('cargo.jefe_principal')).' del proyecto puede aprobar una fase.');
        }
        if ($proyecto->estado !== 'en_ejecucion') {
            abort(422, 'El proyecto está "'.(Proyecto::ESTADOS[$proyecto->estado] ?? $proyecto->estado).'": no se pueden aprobar fases.');
        }
        RolProyecto::exigirSinConflicto($proyecto, $usuario);
        if (! $fase->esActiva()) {
            abort(422, 'Solo se aprueba la fase actual del proyecto.');
        }

        $pendientes = Entregable::where('proyecto_fase_id', $fase->id)->where('ciclo', $fase->ciclo_actual)
            ->where('tipo', 'entregable')->where('obligatorio', true)->where('estado', '!=', 'completado')->pluck('titulo');
        if ($pendientes->isNotEmpty()) {
            abort(422, 'Faltan completar entregables obligatorios: '.$pendientes->implode(', ').'.');
        }
        // Compuerta del informe de hito (F7): presentado y con cumplimiento >= umbral.
        $informe = InformesHito::exigirParaAprobar($fase);

        $datos = $request->validate([
            'notas' => ['nullable', 'array'],
            'comentario' => ['nullable', 'string', 'max:2000'],
        ]);
        $rubrica = $proyecto->rubrica()->with(['criterios', 'niveles'])->first();

        $siguiente = DB::transaction(function () use ($fase, $proyecto, $datos, $rubrica, $usuario, $informe) {
            if ($informe?->estado === 'presentado') {
                $informe->update(['estado' => 'aprobado', 'revisado_por' => $usuario->id, 'revisado_at' => now()]);
            }
            $ciclo = FaseCiclo::create([
                'proyecto_fase_id' => $fase->id,
                'ciclo' => $fase->ciclo_actual,
                'comentario' => $datos['comentario'] ?? null,
                'aprobado_por' => $usuario->id,
                'aprobado_at' => now(),
            ]);
            if ($rubrica) {
                $calificacion = Calificador::calificar($ciclo, $rubrica, $datos['notas'] ?? [], $datos['comentario'] ?? null, $usuario);
                $ciclo->forceFill(['nota' => $calificacion->nota_final])->saveQuietly();
            }

            $estadoAnterior = $fase->estado;
            $fase->forceFill(['estado' => 'aprobada', 'fecha_fin_real' => now()->toDateString()])->saveQuietly();
            Actividad::registrar('entregables', 'aprobar', 'Aprobó la fase '.$fase->descripcionActividad().($ciclo->nota !== null ? ' con nota '.number_format($ciclo->nota, 2) : ''),
                $fase, ['estado' => $estadoAnterior], ['estado' => 'aprobada', 'ciclo' => $fase->ciclo_actual, 'nota' => $ciclo->nota]);

            $siguiente = $proyecto->fases()->where('orden', '>', $fase->orden)->orderBy('orden')->first();
            if ($siguiente) {
                // La fecha real de inicio es la primera vez que la fase empieza.
                $siguiente->forceFill(['estado' => 'en_curso', 'fecha_inicio_real' => $siguiente->fecha_inicio_real ?? now()->toDateString()])->saveQuietly();
                FlujoEntregables::asegurarBase($siguiente->fresh('proyecto'));
            } elseif (Conformidades::exigeCierre($proyecto)) {
                // Con contraparte: culmina cuando ella otorga la conformidad de cierre.
                Conformidades::solicitarCierre($proyecto, $usuario);
            } else {
                $proyecto->forceFill(['estado' => 'culminado'])->saveQuietly();
                Actividad::registrar('proyectos', 'estado', 'El proyecto '.$proyecto->codigo.' culminó al aprobarse su última fase.',
                    $proyecto, ['estado' => 'en_ejecucion'], ['estado' => 'culminado']);
            }
            AvanceProyecto::recalcular($proyecto);

            return $siguiente;
        });

        $esperaCierre = ! $siguiente && $proyecto->fresh()->estado === 'en_ejecucion';
        $final = $esperaCierre
            ? 'Era la última fase: el proyecto culmina cuando la '.mb_strtolower(etiqueta('rol.contraparte')).' otorgue la conformidad de cierre.'
            : 'Era la última fase: el proyecto culminó.';
        Notificador::enviar(Notificador::equipo($proyecto), 'fase_aprobada', 'Se aprobó la fase "'.$fase->nombre.'" de '.$proyecto->codigo,
            $siguiente ? 'Ahora está en curso "'.$siguiente->nombre.'" con sus entregables.' : $final,
            '/proyectos/'.$proyecto->id.'?pestana=fases', $proyecto);

        return response()->json([
            'message' => $siguiente
                ? 'Fase "'.$fase->nombre.'" aprobada. Ahora está en curso "'.$siguiente->nombre.'".'
                : 'Fase "'.$fase->nombre.'" aprobada. '.($esperaCierre
                    ? 'Se pidió la conformidad de cierre a la '.mb_strtolower(etiqueta('rol.contraparte')).': el proyecto culmina cuando la otorgue.'
                    : 'El proyecto culminó.'),
        ]);
    }

    public function reabrir(Request $request, ProyectoFase $fase): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $fase->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);

        $adminEditor = AccesoProyectos::veTodos($usuario) && $usuario->puede('entregables', 'editar');
        if (! $adminEditor && ! FlujoEntregables::esJefePrincipal($proyecto, $usuario)) {
            abort(403, 'Solo el '.mb_strtolower(etiqueta('cargo.jefe_principal')).' o el administrador puede reabrir una fase.');
        }
        if (! in_array($proyecto->estado, ['en_ejecucion', 'culminado'], true)) {
            abort(422, 'El proyecto está "'.(Proyecto::ESTADOS[$proyecto->estado] ?? $proyecto->estado).'": no se pueden reabrir fases.');
        }
        if ($fase->estado !== 'aprobada') {
            abort(422, 'Solo se reabre una fase aprobada.');
        }
        if ($proyecto->fases()->where('orden', '>', $fase->orden)->where('estado', 'aprobada')->exists()) {
            abort(422, 'Solo se puede reabrir la última fase aprobada. Reabra primero las fases posteriores.');
        }

        $datos = $request->validate(['motivo' => ['required', 'string', 'min:10', 'max:1000']],
            ['motivo.required' => 'Indique el motivo de la reapertura.', 'motivo.min' => 'Explique el motivo con al menos 10 caracteres.'],
            ['motivo' => 'motivo']);

        $anuladas = collect();
        DB::transaction(function () use ($fase, $proyecto, $datos, $usuario, &$anuladas) {
            FaseCiclo::where('proyecto_fase_id', $fase->id)->where('ciclo', $fase->ciclo_actual)->first()?->forceFill([
                'reabierto_por' => $usuario->id,
                'reabierto_at' => now(),
                'motivo_reapertura' => $datos['motivo'],
            ])->saveQuietly();

            $cicloAnterior = $fase->ciclo_actual;
            $fase->forceFill(['estado' => 'reabierta', 'ciclo_actual' => $cicloAnterior + 1, 'fecha_fin_real' => null])->saveQuietly();

            // La fase siguiente vuelve a esperar (sus entregables se conservan).
            $proyecto->fases()->where('orden', '>', $fase->orden)->activa()->get()
                ->each(fn ($f) => $f->forceFill(['estado' => 'no_iniciada'])->saveQuietly());
            // Si esperaba la conformidad de cierre, ese pedido ya no aplica.
            Conformidades::retirarCierrePendiente($proyecto);

            if ($proyecto->estado === 'culminado') {
                $proyecto->forceFill(['estado' => 'en_ejecucion'])->saveQuietly();
                Actividad::registrar('proyectos', 'estado', 'El proyecto '.$proyecto->codigo.' volvió a ejecución por la reapertura de "'.$fase->nombre.'".',
                    $proyecto, ['estado' => 'culminado'], ['estado' => 'en_ejecucion']);

                // La constancia certificaba un proyecto culminado: deja de ser valida.
                $motivo = 'Anulada al reabrir la fase "'.$fase->nombre.'": el proyecto volvió a ejecución. Motivo de la reapertura: '.$datos['motivo'];
                $anuladas = Constancia::where('proyecto_id', $proyecto->id)->where('estado', 'vigente')->lockForUpdate()->get();
                foreach ($anuladas as $constancia) {
                    $constancia->update(['estado' => 'anulada', 'anulada_at' => now(), 'anulada_por' => $usuario->id, 'motivo_anulacion' => mb_substr($motivo, 0, 500)]);
                    Actividad::registrar('proyectos', 'anular', 'Anuló la constancia '.$constancia->descripcionActividad().' al reabrir una fase', $constancia);
                }
            }

            Actividad::registrar('entregables', 'reabrir', 'Reabrió la fase '.$fase->descripcionActividad().' (ciclo '.($cicloAnterior + 1).'). Motivo: '.$datos['motivo'],
                $fase, ['estado' => 'aprobada', 'ciclo' => $cicloAnterior], ['estado' => 'reabierta', 'ciclo' => $cicloAnterior + 1, 'motivo' => $datos['motivo']]);

            FlujoEntregables::asegurarBase($fase->fresh('proyecto'));
            AvanceProyecto::recalcular($proyecto);
        });

        Notificador::enviar(Notificador::equipo($proyecto), 'fase_reabierta', 'Se reabrió la fase "'.$fase->nombre.'" de '.$proyecto->codigo,
            'Motivo: '.$datos['motivo'], '/proyectos/'.$proyecto->id.'?pestana=fases', $proyecto);

        $aviso = $anuladas->isNotEmpty()
            ? ' Se anuló la constancia '.$anuladas->pluck('codigo')->implode(', ').'; se podrá emitir una nueva cuando el proyecto vuelva a culminar.'
            : '';

        return response()->json(['message' => 'Fase "'.$fase->nombre.'" reabierta (ciclo '.$fase->ciclo_actual.'). Se crearon de nuevo sus entregables de plantilla.'.$aviso]);
    }

    /** Notas de fases (por ciclo) y de entregables, y nota final ponderada del proyecto. */
    public function calificaciones(Request $request, Proyecto $proyecto): JsonResponse
    {
        AccesoProyectos::verificar($proyecto, $request->user());
        $proyecto->load(['rubrica:id,nombre,escala_min,escala_max', 'fases.ciclos.calificacion.detalles', 'fases.ciclos.aprobador:id,nombres,apellidos']);

        $entregables = Entregable::where('proyecto_id', $proyecto->id)->where('tipo', 'entregable')->whereNotNull('nota')
            ->with(['calificacion.detalles', 'calificacion.evaluador:id,nombres,apellidos'])->orderBy('proyecto_fase_id')->orderBy('ciclo')->orderBy('id')->get();

        $sumaPesos = 0.0;
        $suma = 0.0;
        $fases = $proyecto->fases->map(function (ProyectoFase $f) use ($entregables, &$suma, &$sumaPesos) {
            // Vale la nota del ultimo ciclo aprobado que no fue reabierto.
            $vigente = $f->estado === 'aprobada' ? $f->ciclos->whereNull('reabierto_at')->sortByDesc('ciclo')->first() : null;
            if ($vigente?->nota !== null) {
                $suma += $f->peso * $vigente->nota;
                $sumaPesos += $f->peso;
            }

            return [
                'id' => $f->id,
                'orden' => $f->orden,
                'nombre' => $f->nombre,
                'peso' => $f->peso,
                'estado' => $f->estado,
                'nota' => $vigente?->nota,
                'nivel' => $vigente?->calificacion?->nivel,
                'ciclos' => $f->ciclos->map(fn ($c) => [
                    'ciclo' => $c->ciclo,
                    'nota' => $c->nota,
                    'aprobado_por' => $c->aprobador?->nombre_completo,
                    'aprobado_at' => $c->aprobado_at?->format('Y-m-d H:i:s'),
                    'reabierto' => $c->reabierto_at !== null,
                    'motivo_reapertura' => $c->motivo_reapertura,
                    'calificacion' => $c->calificacion?->resumen(),
                ])->values(),
                'entregables' => $entregables->where('proyecto_fase_id', $f->id)->map(fn ($e) => [
                    'id' => $e->id,
                    'titulo' => $e->titulo,
                    'ciclo' => $e->ciclo,
                    'nota' => $e->nota,
                    'nivel' => $e->calificacion?->nivel,
                    'evaluador' => $e->calificacion?->evaluador?->nombre_completo,
                    'fecha' => $e->calificacion?->created_at?->format('Y-m-d H:i:s'),
                    'detalles' => $e->calificacion?->resumen()['detalles'] ?? [],
                ])->values(),
            ];
        })->values();

        $todas = $proyecto->fases->every(fn ($f) => $f->estado === 'aprobada');

        return response()->json([
            'rubrica' => $proyecto->rubrica?->only(['id', 'nombre', 'escala_min', 'escala_max']),
            'fases' => $fases,
            'nota_final' => $sumaPesos > 0 ? round($suma / $sumaPesos, 2) : null,
            'nota_final_definitiva' => $todas && $sumaPesos > 0,
        ]);
    }
}
