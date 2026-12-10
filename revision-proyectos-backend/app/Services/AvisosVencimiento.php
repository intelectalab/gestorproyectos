<?php

namespace App\Services;

use App\Models\Entregable;

/**
 * Avisos automaticos de entregables obligatorios de proyectos en ejecucion:
 *  - por vencer (vence en N dias o menos, N = semaforo.ambar_dias): al consultor;
 *  - vencido (fecha limite pasada sin completar): al consultor y a los jefes.
 * Cada aviso se envia una sola vez por entregable y fecha limite (clave).
 */
class AvisosVencimiento
{
    /** @return array{por_vencer: int, vencidos: int} */
    public static function ejecutar(): array
    {
        $hoy = now()->startOfDay();
        $dias = (int) Configuracion::valor('semaforo.ambar_dias', 5);
        $totales = ['por_vencer' => 0, 'vencidos' => 0];

        Entregable::with(['proyecto', 'asignados:id'])
            ->where('tipo', 'entregable')->where('obligatorio', true)->whereIn('estado', ['pendiente', 'observado'])
            ->whereNotNull('fecha_limite')->whereDate('fecha_limite', '<=', $hoy->copy()->addDays($dias)->toDateString())
            ->whereHas('proyecto', fn ($p) => $p->where('estado', 'en_ejecucion'))
            ->whereHas('fase', fn ($f) => $f->activa()->whereColumn('proyecto_fases.ciclo_actual', 'entregables.ciclo'))
            ->chunkById(200, function ($entregables) use ($hoy, &$totales) {
                foreach ($entregables as $e) {
                    $proyecto = $e->proyecto;
                    $limite = $e->fecha_limite->format('d/m/Y');
                    $url = '/entregables/'.$e->id;
                    $sufijo = $e->id.':'.$e->fecha_limite->format('Ymd');

                    if ($e->fecha_limite->lt($hoy)) {
                        $totales['vencidos'] += Notificador::enviar($e->asignados->pluck('id'), 'entregable_vencido', 'Venció "'.$e->titulo.'"',
                            "La fecha límite era el {$limite}. Entréguelo o pida una nueva fecha al ".mb_strtolower(etiqueta('rol.jefe')).'.',
                            $url, $proyecto, 'vencido:'.$sufijo);
                        $totales['vencidos'] += Notificador::enviar(Notificador::equipo($proyecto, 'jefe'), 'entregable_vencido',
                            'Venció "'.$e->titulo.'" en '.$proyecto->codigo, "La fecha límite era el {$limite} y aún no se entrega.",
                            $url, $proyecto, 'vencido-jefe:'.$sufijo);
                    } else {
                        $faltan = (int) $hoy->diffInDays($e->fecha_limite);
                        $totales['por_vencer'] += Notificador::enviar($e->asignados->pluck('id'), 'entregable_por_vencer',
                            '"'.$e->titulo.'" vence '.($faltan === 0 ? 'hoy' : ($faltan === 1 ? 'mañana' : "en {$faltan} días")),
                            "Fecha límite: {$limite}.", $url, $proyecto, 'porvencer:'.$sufijo);
                    }
                }
            });

        return $totales;
    }
}
