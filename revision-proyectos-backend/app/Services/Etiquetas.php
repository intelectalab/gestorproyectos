<?php

namespace App\Services;

use App\Models\Etiqueta;
use Illuminate\Support\Facades\Cache;

/**
 * Lectura de etiquetas globales con cache. Se limpia al editar una etiqueta.
 */
class Etiquetas
{
    private const CACHE_TODAS = 'etiquetas.todas';
    private const CACHE_VERSION = 'etiquetas.version';

    public static function todas(): array
    {
        return Cache::rememberForever(self::CACHE_TODAS, function () {
            return Etiqueta::orderBy('grupo')->orderBy('orden')
                ->get(['clave', 'singular', 'plural', 'genero'])
                ->mapWithKeys(fn ($e) => [$e->clave => [
                    'singular' => $e->singular,
                    'plural' => $e->plural ?: $e->singular,
                    'genero' => $e->genero,
                ]])
                ->all();
        });
    }

    public static function texto(string $clave, string $forma = 'singular', ?string $porDefecto = null): string
    {
        $etiqueta = self::todas()[$clave] ?? null;

        return $etiqueta[$forma] ?? $porDefecto ?? $clave;
    }

    public static function version(): string
    {
        return Cache::rememberForever(self::CACHE_VERSION, fn () => (string) now()->timestamp);
    }

    public static function limpiar(): void
    {
        Cache::forget(self::CACHE_TODAS);
        Cache::forever(self::CACHE_VERSION, (string) now()->timestamp);
    }
}
