<?php

namespace App\Services;

use App\Models\Correlativo;
use Illuminate\Support\Facades\DB;

/**
 * Numeros correlativos por tipo y anio. Se reinician cada anio.
 * Debe llamarse dentro de una transaccion: la fila queda bloqueada hasta
 * terminar, asi dos personas nunca reciben el mismo numero.
 */
class Correlativos
{
    /** Ejemplo: siguiente('proyecto', 'PIA') => "PIA-2026-0001". */
    public static function siguiente(string $tipo, string $prefijo, ?int $anio = null): string
    {
        $anio ??= (int) now()->format('Y');

        return DB::transaction(function () use ($tipo, $prefijo, $anio) {
            Correlativo::query()->insertOrIgnore([
                'tipo' => $tipo, 'anio' => $anio, 'ultimo' => 0, 'created_at' => now(), 'updated_at' => now(),
            ]);

            $fila = Correlativo::where('tipo', $tipo)->where('anio', $anio)->lockForUpdate()->first();
            $fila->update(['ultimo' => $fila->ultimo + 1]);

            return sprintf('%s-%d-%04d', $prefijo, $anio, $fila->ultimo);
        });
    }
}
