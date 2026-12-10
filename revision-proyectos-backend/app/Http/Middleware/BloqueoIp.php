<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/** Rechaza las peticiones desde IP bloqueadas en el modulo de seguridad. */
class BloqueoIp
{
    public const CLAVE_CACHE = 'seguridad.ip_bloqueadas';

    public function handle(Request $request, Closure $next): Response
    {
        $bloqueadas = Cache::remember(self::CLAVE_CACHE, 60, fn () => DB::table('ip_bloqueadas')->whereNull('deleted_at')
            ->where(fn ($q) => $q->whereNull('hasta')->orWhere('hasta', '>', now()))->pluck('ip')
            ->map(fn ($ip) => self::normalizar($ip))->all());

        if (in_array(self::normalizar((string) $request->ip()), $bloqueadas, true)) {
            return response()->json([
                'message' => 'El acceso desde su conexión está bloqueado por seguridad. Comuníquese con el administrador.',
                'codigo' => 'IP_BLOQUEADA',
            ], 403);
        }

        return $next($request);
    }

    /** Forma canonica de una IP: "2001:DB8:0::1" y "2001:db8::1" son la misma. */
    public static function normalizar(string $ip): string
    {
        $binaria = @inet_pton(trim($ip));

        return $binaria === false ? mb_strtolower(trim($ip)) : (string) inet_ntop($binaria);
    }
}
