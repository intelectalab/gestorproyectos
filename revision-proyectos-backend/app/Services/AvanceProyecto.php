<?php

namespace App\Services;

use App\Models\Entregable;
use App\Models\Proyecto;
use Carbon\Carbon;

/**
 * Avance y semaforo de un proyecto.
 *
 * Avance real = suma(peso de fase x avance de fase) / suma de pesos, donde:
 *   fase aprobada = 100 %, fase en curso = % de entregables obligatorios del
 *   ciclo actual completados (tope 90 % hasta que el jefe la apruebe),
 *   fase no iniciada = 0 %.
 * Avance planificado = suma(peso x % del tiempo de la fase ya transcurrido).
 * Semaforo (solo en ejecucion):
 *   rojo  = el planificado supera al real en mas de N puntos, o hay un
 *           entregable obligatorio vencido;
 *   ambar = la diferencia llega a M puntos, o un obligatorio sin entregar
 *           vence en D dias o menos;
 *   verde = en los demas casos.
 */
class AvanceProyecto
{
    public static function calcular(Proyecto $proyecto): array
    {
        $proyecto->loadMissing('fases');
        $hoy = now()->startOfDay();
        $pesoTotal = max(0.0001, (float) $proyecto->fases->sum('peso'));
        $real = 0.0;
        $planificado = 0.0;
        $porFase = [];

        $obligatorios = Entregable::where('proyecto_id', $proyecto->id)->where('tipo', 'entregable')->where('obligatorio', true)
            ->get(['id', 'proyecto_fase_id', 'ciclo', 'estado', 'fecha_limite']);

        foreach ($proyecto->fases as $fase) {
            $delCiclo = $obligatorios->where('proyecto_fase_id', $fase->id)->where('ciclo', $fase->ciclo_actual);
            $avanceFase = match (true) {
                $proyecto->estado === 'culminado', $fase->estado === 'aprobada' => 100.0,
                $fase->esActiva() && $delCiclo->count() > 0 => min(90.0, $delCiclo->where('estado', 'completado')->count() / $delCiclo->count() * 100),
                default => 0.0,
            };
            $real += $fase->peso * $avanceFase;
            $planificado += $fase->peso * self::fraccionTranscurrida($fase->fecha_inicio, $fase->fecha_fin, $hoy) * 100;
            $porFase[$fase->orden] = (int) round($avanceFase);
        }

        $real = round($real / $pesoTotal, 2);
        $planificado = round($planificado / $pesoTotal, 2);
        $semaforo = null;
        $motivo = null;

        if ($proyecto->estado === 'en_ejecucion') {
            $faseActual = $proyecto->fases->first(fn ($f) => $f->esActiva());
            $pendientes = $faseActual
                ? $obligatorios->where('proyecto_fase_id', $faseActual->id)->where('ciclo', $faseActual->ciclo_actual)->where('estado', '!=', 'completado')
                : collect();
            $vencido = $pendientes->contains(fn ($e) => $e->fecha_limite && $e->fecha_limite->lt($hoy));
            $diasAmbar = (int) Configuracion::valor('semaforo.ambar_dias', 5);
            $porVencer = $pendientes->contains(fn ($e) => $e->fecha_limite && in_array($e->estado, ['pendiente', 'observado'], true)
                && (int) $hoy->diffInDays($e->fecha_limite, false) <= $diasAmbar);
            $diferencia = $planificado - $real;

            $rojoPuntos = (float) Configuracion::valor('semaforo.rojo_puntos', 15);
            $ambarPuntos = (float) Configuracion::valor('semaforo.ambar_puntos', 5);
            $semaforo = match (true) {
                $vencido || $diferencia > $rojoPuntos => 'rojo',
                $porVencer || $diferencia >= $ambarPuntos => 'ambar',
                default => 'verde',
            };
            // Motivo legible del color (lo usa el asistente); no cambia el calculo.
            $atraso = 'el avance real ('.round($real).' %) está '.round($diferencia).' puntos por debajo del planificado ('.round($planificado).' %)';
            $motivo = match (true) {
                $vencido => 'Tiene '.$pendientes->filter(fn ($e) => $e->fecha_limite && $e->fecha_limite->lt($hoy))->count()
                    .' '.mb_strtolower(etiqueta('termino.entregable', 'singular')).'(s) obligatorio(s) vencido(s) en la fase actual'
                    .($diferencia > $rojoPuntos ? ' y '.$atraso : '').'.',
                $diferencia > $rojoPuntos => ucfirst($atraso).'.',
                $porVencer => 'Un '.mb_strtolower(etiqueta('termino.entregable')).' obligatorio sin entregar vence en '.$diasAmbar.' días o menos.',
                $diferencia >= $ambarPuntos => ucfirst($atraso).'.',
                default => 'El avance va de acuerdo con lo planificado.',
            };
        }

        return [
            'real' => $proyecto->estado === 'culminado' ? 100.0 : $real,
            'planificado' => $planificado,
            'semaforo' => $semaforo,
            'motivo' => $motivo,
            'por_fase' => $porFase,
        ];
    }

    /** Recalcula y guarda avance y semaforo (sin registrar en el historial: es un calculo). */
    public static function recalcular(Proyecto $proyecto): array
    {
        self::sincronizarEstadosFase($proyecto);
        $resultado = self::calcular($proyecto->fresh('fases') ?? $proyecto);
        $proyecto->forceFill([
            'avance' => $resultado['real'],
            'avance_planificado' => $resultado['planificado'],
            'semaforo' => $resultado['semaforo'],
        ])->saveQuietly();

        return $resultado;
    }

    /**
     * Estado de la fase actual segun sus entregables: "En revision" cuando todos los
     * obligatorios del ciclo estan completos (lista para aprobar); si no, "En curso"
     * (o "Reabierta" desde el segundo ciclo).
     */
    public static function sincronizarEstadosFase(Proyecto $proyecto): void
    {
        if ($proyecto->estado !== 'en_ejecucion') {
            return;
        }
        foreach ($proyecto->fases()->activa()->get() as $fase) {
            $pendientes = Entregable::where('proyecto_fase_id', $fase->id)->where('ciclo', $fase->ciclo_actual)
                ->where('tipo', 'entregable')->where('obligatorio', true)->where('estado', '!=', 'completado')->exists();
            $nuevo = $pendientes ? $fase->estadoDeTrabajo() : 'en_revision';
            if ($fase->estado !== $nuevo) {
                $fase->forceFill(['estado' => $nuevo])->saveQuietly();
            }
        }
    }

    /** Recalcula todos los proyectos en ejecucion; devuelve cuantos. */
    public static function recalcularEnEjecucion(): int
    {
        $total = 0;
        Proyecto::where('estado', 'en_ejecucion')->with('fases')->chunkById(100, function ($proyectos) use (&$total) {
            foreach ($proyectos as $proyecto) {
                self::recalcular($proyecto);
                $total++;
            }
        });

        return $total;
    }

    private static function fraccionTranscurrida(?Carbon $inicio, ?Carbon $fin, Carbon $hoy): float
    {
        if (! $inicio || ! $fin || $hoy->lt($inicio)) {
            return 0.0;
        }
        if ($hoy->gte($fin)) {
            return 1.0;
        }
        $total = max(1, (int) $inicio->diffInDays($fin) + 1);

        return ((int) $inicio->diffInDays($hoy) + 1) / $total;
    }
}
