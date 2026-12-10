<?php

namespace App\Services;

use App\Models\Indicador;
use App\Models\InformeHito;
use App\Models\ProyectoFase;
use Illuminate\Support\Collection;

/**
 * Calculos del informe de hito (F7). El cumplimiento de cada indicador es el mismo que
 * muestra la pestana Indicadores (Indicador::cumplimiento, que considera la linea base);
 * el del informe es el promedio. Un indicador sin mediciones cuenta como 0 %.
 */
class InformesHito
{
    public static function umbral(): float
    {
        return (float) Configuracion::valor('hitos.umbral_cumplimiento', 70);
    }

    public static function exigido(): bool
    {
        return (bool) Configuracion::valor('hitos.exigir_informe', true);
    }

    /** Indicadores que evalua el informe de la fase. */
    public static function indicadoresDe(ProyectoFase $fase): Collection
    {
        return Indicador::with('ultimaMedicion')->where('proyecto_fase_id', $fase->id)->orderBy('orden')->orderBy('id')->get();
    }

    /** Filas con el valor de hoy (el informe aun no se presenta). */
    public static function vistaPrevia(ProyectoFase $fase, ?InformeHito $informe): Collection
    {
        $comentarios = $informe ? $informe->indicadores()->pluck('comentario', 'indicador_id') : collect();

        return self::indicadoresDe($fase)->map(function (Indicador $i) use ($comentarios) {
            $logrado = $i->ultimaMedicion?->valor;

            return [
                'indicador_id' => $i->id, 'nombre' => $i->nombre, 'unidad' => $i->unidad,
                'linea_base' => $i->linea_base, 'meta' => $i->meta, 'logrado' => $logrado,
                'cumplimiento' => (float) ($i->cumplimiento($logrado) ?? 0),
                'comentario' => $comentarios[$i->id] ?? null,
            ];
        })->values();
    }

    /** Promedio de cumplimientos; null si la fase no tiene indicadores. */
    public static function promedio(Collection $cumplimientos): ?float
    {
        return $cumplimientos->isEmpty() ? null : round($cumplimientos->map(fn ($c) => (float) $c)->avg(), 2);
    }

    /** Comentarios del borrador: se guardan en filas sin valores (se completan al presentar). */
    public static function guardarComentarios(InformeHito $informe, array $comentarios): void
    {
        foreach (self::indicadoresDe($informe->fase) as $indicador) {
            $fila = $informe->indicadores()->where('indicador_id', $indicador->id)->first();
            $comentario = $comentarios[$indicador->id] ?? $fila?->comentario;
            $fila
                ? $fila->update(['comentario' => $comentario])
                : $informe->indicadores()->create(['indicador_id' => $indicador->id, 'meta' => $indicador->meta, 'linea_base' => $indicador->linea_base, 'comentario' => $comentario]);
        }
    }

    /** Al presentar: copia meta y valor logrado de hoy y calcula el cumplimiento del informe. */
    public static function fijarIndicadores(InformeHito $informe, array $comentarios): void
    {
        $anteriores = $informe->indicadores()->pluck('comentario', 'indicador_id');
        // La copia anterior (de un borrador o de una presentacion observada) queda en la Papelera.
        $informe->indicadores()->get()->each->delete();

        $cumplimientos = collect();
        foreach (self::indicadoresDe($informe->fase) as $indicador) {
            $logrado = $indicador->ultimaMedicion?->valor;
            $cumplimiento = (float) ($indicador->cumplimiento($logrado) ?? 0);
            $cumplimientos->push($cumplimiento);
            $informe->indicadores()->create([
                'indicador_id' => $indicador->id,
                'linea_base' => $indicador->linea_base,
                'meta' => $indicador->meta,
                'logrado' => $logrado,
                'cumplimiento' => $cumplimiento,
                'comentario' => $comentarios[$indicador->id] ?? $anteriores[$indicador->id] ?? null,
            ]);
        }
        $informe->forceFill(['cumplimiento' => self::promedio($cumplimientos)])->save();
    }

    /** "Cumplimiento 82 % (umbral 70 %)." o aviso de que no tiene indicadores. */
    public static function textoCumplimiento(InformeHito $informe): string
    {
        if ($informe->cumplimiento === null) {
            return 'La fase no tiene indicadores: el informe vale por su análisis.';
        }
        $umbral = self::umbral();

        return 'Cumplimiento '.self::numero($informe->cumplimiento).' % (umbral '.self::numero($umbral).' %)'
            .($informe->cumplimiento < $umbral ? ': no alcanza el umbral, la fase no se podrá aprobar.' : '.');
    }

    /**
     * Compuerta: aborta la aprobacion de la fase si el informe no esta presentado o no
     * alcanza el umbral. Devuelve el informe (o null si la exigencia esta apagada).
     */
    public static function exigirParaAprobar(ProyectoFase $fase): ?InformeHito
    {
        $informe = InformeHito::where('proyecto_fase_id', $fase->id)->where('ciclo', $fase->ciclo_actual)->first();
        if (! self::exigido()) {
            return $informe;
        }
        $nombre = mb_strtolower(etiqueta('termino.informe_hito'));
        if (! $informe || $informe->estado !== 'presentado') {
            abort(422, match ($informe?->estado) {
                'observado' => "El {$nombre} está observado: el equipo debe corregirlo y volver a presentarlo.",
                default => "Falta que el equipo presente el {$nombre} de esta fase.",
            });
        }
        if ($informe->cumplimiento !== null && $informe->cumplimiento < self::umbral()) {
            abort(422, 'El cumplimiento del '.$nombre.' es '.self::numero($informe->cumplimiento).' %, menor al umbral de '
                .self::numero(self::umbral()).' %: la fase no se puede aprobar. Obsérvelo para que el equipo actualice sus indicadores.');
        }

        return $informe;
    }

    private static function numero(float $valor): string
    {
        return rtrim(rtrim(number_format($valor, 2, '.', ''), '0'), '.');
    }
}
