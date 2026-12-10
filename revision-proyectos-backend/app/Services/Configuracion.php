<?php

namespace App\Services;

use App\Models\Configuracion as ConfiguracionModelo;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;

/**
 * Lectura de la configuracion general con cache.
 */
class Configuracion
{
    private const CACHE = 'configuraciones.todas';

    private static function todas(): array
    {
        return Cache::rememberForever(self::CACHE, function () {
            return ConfiguracionModelo::all(['clave', 'valor', 'tipo', 'es_publica'])
                ->keyBy('clave')
                ->map(fn ($c) => ['valor' => $c->valor, 'tipo' => $c->tipo, 'es_publica' => (bool) $c->es_publica])
                ->all();
        });
    }

    public static function valor(string $clave, mixed $porDefecto = null): mixed
    {
        $fila = self::todas()[$clave] ?? null;
        if (! $fila || $fila['valor'] === null || $fila['valor'] === '') {
            return $porDefecto;
        }

        return self::convertir($fila['valor'], $fila['tipo']);
    }

    /** Configuracion que se puede mostrar sin iniciar sesion (login y portal). */
    public static function publicas(): array
    {
        $resultado = [];
        foreach (self::todas() as $clave => $fila) {
            if ($fila['es_publica'] && $fila['tipo'] !== 'secreto') {
                $resultado[$clave] = $fila['valor'] === null ? null : self::convertir($fila['valor'], $fila['tipo']);
            }
        }

        return $resultado;
    }

    public static function limpiar(): void
    {
        Cache::forget(self::CACHE);
    }

    /** Valor guardado tal cual (sin convertir); para comparar cambios. */
    public static function crudo(string $clave): ?string
    {
        return self::todas()[$clave]['valor'] ?? null;
    }

    /** Tipo de una clave existente, o null si no existe. */
    public static function tipo(string $clave): ?string
    {
        return self::todas()[$clave]['tipo'] ?? null;
    }

    /**
     * Guarda varias claves. Los secretos se cifran; un secreto vacio se ignora
     * (significa "no cambiar"). Devuelve [antes, despues] para el historial,
     * con los secretos ocultos.
     */
    public static function guardar(array $valores, ?int $usuarioId): array
    {
        $antes = [];
        $despues = [];

        foreach ($valores as $clave => $valor) {
            $fila = ConfiguracionModelo::where('clave', $clave)->first();
            if (! $fila) {
                continue;
            }
            if ($fila->tipo === 'secreto') {
                if ($valor === null || $valor === '') {
                    continue;
                }
                $nuevo = Crypt::encryptString((string) $valor);
            } else {
                $nuevo = match (true) {
                    $valor === null || $valor === '' => null,
                    is_bool($valor) => $valor ? '1' : '0',
                    is_array($valor) => json_encode($valor, JSON_UNESCAPED_UNICODE),
                    default => trim((string) $valor),
                };
                if ($nuevo === $fila->valor) {
                    continue;
                }
            }

            $antes[$clave] = $fila->tipo === 'secreto' ? '(oculto)' : $fila->valor;
            $despues[$clave] = $fila->tipo === 'secreto' ? '(oculto, actualizado)' : $nuevo;
            $fila->update(['valor' => $nuevo, 'updated_by' => $usuarioId]);
        }

        self::limpiar();

        return [$antes, $despues];
    }

    private static function convertir(string $valor, string $tipo): mixed
    {
        return match ($tipo) {
            'numero' => is_numeric($valor) ? (int) $valor : 0,
            'booleano' => in_array($valor, ['1', 'true'], true),
            'json' => json_decode($valor, true),
            'secreto' => rescue(fn () => Crypt::decryptString($valor), null, false),
            default => $valor,
        };
    }
}
