<?php

namespace App\Services;

use App\Models\Calificacion;
use App\Models\Rubrica;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\ValidationException;

/**
 * Califica con una rubrica: una nota por criterio, nota final ponderada y
 * nivel de logro. Guarda copia de cada criterio y su peso.
 */
class Calificador
{
    /** Reglas para recibir las notas: notas[criterio_id] = nota. */
    public static function validarNotas(Rubrica $rubrica, array $notas): array
    {
        $rubrica->loadMissing('criterios');
        $errores = [];
        $limpias = [];

        foreach ($rubrica->criterios as $criterio) {
            $nota = $notas[$criterio->id] ?? null;
            if ($nota === null || $nota === '' || ! is_numeric($nota)) {
                $errores["notas.{$criterio->id}"] = "Ingrese la nota de \"{$criterio->nombre}\".";
                continue;
            }
            $nota = (float) $nota;
            if ($nota < $rubrica->escala_min || $nota > $rubrica->escala_max) {
                $errores["notas.{$criterio->id}"] = "La nota de \"{$criterio->nombre}\" debe estar entre {$rubrica->escala_min} y {$rubrica->escala_max}.";
                continue;
            }
            $limpias[$criterio->id] = $nota;
        }

        if ($errores) {
            throw ValidationException::withMessages($errores);
        }

        return $limpias;
    }

    public static function notaFinal(Rubrica $rubrica, array $notas): float
    {
        return round($rubrica->criterios->sum(fn ($c) => ($notas[$c->id] ?? 0) * $c->peso / 100), 2);
    }

    /** Nivel cuyo rango contiene la nota (con notas decimales cuenta el nivel cuyo "desde" no la supera). */
    public static function nivel(Rubrica $rubrica, float $nota): ?string
    {
        $rubrica->loadMissing('niveles');

        return $rubrica->niveles->sortBy('nota_min')->filter(fn ($n) => $n->nota_min <= $nota)->last()?->nombre;
    }

    public static function calificar(Model $calificable, Rubrica $rubrica, array $notas, ?string $comentario, User $evaluador): Calificacion
    {
        $notas = self::validarNotas($rubrica, $notas);
        $final = self::notaFinal($rubrica, $notas);

        $calificacion = Calificacion::create([
            'calificable_type' => $calificable::class,
            'calificable_id' => $calificable->getKey(),
            'rubrica_id' => $rubrica->id,
            'evaluador_id' => $evaluador->id,
            'nota_final' => $final,
            'nivel' => self::nivel($rubrica, $final),
            'comentario' => $comentario,
        ]);

        foreach ($rubrica->criterios as $criterio) {
            $calificacion->detalles()->create([
                'rubrica_criterio_id' => $criterio->id,
                'criterio' => $criterio->nombre,
                'peso' => $criterio->peso,
                'nota' => $notas[$criterio->id],
            ]);
        }

        Actividad::registrar('entregables', 'calificar',
            'Calificó con '.$final.' ('.($calificacion->nivel ?? 'sin nivel').') '.(method_exists($calificable, 'descripcionActividad') ? $calificable->descripcionActividad() : ''),
            $calificable, null, ['nota' => $final, 'notas' => collect($rubrica->criterios)->mapWithKeys(fn ($c) => [$c->nombre => $notas[$c->id]])->all()]);

        return $calificacion;
    }
}
