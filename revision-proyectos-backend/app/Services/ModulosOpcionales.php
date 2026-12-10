<?php

namespace App\Services;

use App\Models\ModuloOpcional;
use Illuminate\Support\Facades\Cache;

/** Consulta de los modulos opcionales encendidos (con cache). */
class ModulosOpcionales
{
    private const CLAVE_CACHE = 'modulos_opcionales';

    /** ['contraparte' => false, 'etica' => true, ...] */
    public static function estados(): array
    {
        return Cache::rememberForever(self::CLAVE_CACHE, fn () => ModuloOpcional::orderBy('orden')->pluck('activo', 'clave')
            ->map(fn ($v) => (bool) $v)->all());
    }

    public static function activo(string $clave): bool
    {
        return self::estados()[$clave] ?? false;
    }

    /** Corta la peticion si el modulo esta apagado. */
    public static function exigir(string $clave): void
    {
        if (! self::activo($clave)) {
            abort(404, 'Esta opción no está disponible: el módulo "'.etiqueta('modulo.'.$clave).'" está desactivado.');
        }
    }

    public static function limpiar(): void
    {
        Cache::forget(self::CLAVE_CACHE);
    }
}
