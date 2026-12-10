<?php

namespace App\Services\Demo;

use App\Models\Rol;
use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use RuntimeException;

/**
 * Peticiones internas a la API (sin red) para sembrar los datos de demostracion
 * con las mismas validaciones, permisos y bitacora que usa el sistema.
 *
 * Cada persona entra con su propio token (como en AuthController::login: el token
 * guarda el perfil activo). Entre peticion y peticion se olvidan los guardias de
 * autenticacion para que cada una use solo el token que envia.
 *
 * Reloj simulado: las acciones ocurren en fechas pasadas relativas a hoy
 * (America/Lima), asi la demostracion siempre tiene cosas vencidas y por vencer.
 */
class ClienteApiDemo
{
    public const NOMBRE_TOKEN = 'demo-sembrar';

    public const AGENTE = 'demo:sembrar (siembra de datos de demostracion)';

    /** Hoy real, antes de mover el reloj. */
    public readonly CarbonImmutable $hoy;

    /** Momento real en que empezo la siembra. */
    public readonly CarbonImmutable $ahoraReal;

    private Carbon $reloj;

    /** @var array<string, string> "user_id:rol" => token en texto plano */
    private array $tokens = [];

    /** @var array<string, int> slug => id */
    private array $roles = [];

    public int $peticiones = 0;

    public function __construct(private readonly Kernel $kernel)
    {
        $this->ahoraReal = CarbonImmutable::now(config('app.timezone'));
        $this->hoy = $this->ahoraReal->startOfDay();
        $this->reloj = $this->ahoraReal->toMutable();
        $this->roles = Rol::pluck('id', 'slug')->all();
    }

    /** Pone el reloj en hoy + $dias (negativo = pasado) a la hora indicada. */
    public function dia(int $dias, string $hora = '09:00'): void
    {
        [$h, $m] = array_map('intval', explode(':', $hora));
        $fecha = $this->hoy->addDays($dias)->setTime($h, $m)->toMutable();
        // Nunca despues del momento real: lo sembrado no puede venir del futuro.
        $this->reloj = $fecha->greaterThan($this->ahoraReal) ? $this->ahoraReal->toMutable() : $fecha;
        $this->aplicarReloj();
    }

    /** Fecha (Y-m-d) relativa a hoy, para los datos que se envian. */
    public function fecha(int $dias): string
    {
        return $this->hoy->addDays($dias)->toDateString();
    }

    /** Avanza unos minutos: cada accion queda con su propia hora. */
    public function avanzar(int $min = 2, int $max = 9): void
    {
        $siguiente = $this->reloj->copy()->addMinutes(mt_rand($min, $max));
        if ($siguiente->lessThanOrEqualTo($this->ahoraReal)) {
            $this->reloj = $siguiente;
        }
        $this->aplicarReloj();
    }

    public function restaurarReloj(): void
    {
        Carbon::setTestNow();
        CarbonImmutable::setTestNow();
    }

    private function aplicarReloj(): void
    {
        Carbon::setTestNow($this->reloj->copy());
        CarbonImmutable::setTestNow($this->reloj->toImmutable());
    }

    /** Token de la persona con un perfil (se crea una vez, sin vencimiento, durante la siembra). */
    private function token(User $usuario, string $rol): string
    {
        $clave = $usuario->id.':'.$rol;
        if (! isset($this->tokens[$clave])) {
            $rolId = $this->roles[$rol] ?? throw new RuntimeException("No existe el perfil \"{$rol}\".");
            $nuevo = $usuario->createToken(self::NOMBRE_TOKEN, ['*']);
            // "recordar" evita que el cierre por inactividad corte la siembra al mover el reloj.
            $nuevo->accessToken->forceFill([
                'rol_id' => $rolId, 'ip' => '127.0.0.1', 'user_agent' => self::AGENTE, 'recordar' => true,
            ])->save();
            $this->tokens[$clave] = $nuevo->plainTextToken;
        }

        return $this->tokens[$clave];
    }

    public function get(User $usuario, string $rol, string $uri, array $datos = []): array
    {
        return $this->peticion($usuario, $rol, 'GET', $uri, $datos);
    }

    public function post(User $usuario, string $rol, string $uri, array $datos = [], array $archivos = []): array
    {
        return $this->peticion($usuario, $rol, 'POST', $uri, $datos, $archivos);
    }

    public function put(User $usuario, string $rol, string $uri, array $datos = []): array
    {
        return $this->peticion($usuario, $rol, 'PUT', $uri, $datos);
    }

    /**
     * Ejecuta la peticion en el kernel HTTP y devuelve el JSON. Cualquier respuesta
     * de error corta la siembra con el motivo que dio el servidor.
     */
    public function peticion(User $usuario, string $rol, string $metodo, string $uri, array $datos = [], array $archivos = []): array
    {
        $this->avanzar();
        $token = $this->token($usuario, $rol);
        app('auth')->forgetGuards();

        $request = Request::create('/api/'.ltrim($uri, '/'), $metodo, $datos, [], $archivos, [
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_AUTHORIZATION' => 'Bearer '.$token,
            'REMOTE_ADDR' => '127.0.0.1',
            'HTTP_USER_AGENT' => self::AGENTE,
        ]);

        $respuesta = $this->kernel->handle($request);
        app('auth')->forgetGuards();
        $this->peticiones++;

        $estado = $respuesta->getStatusCode();
        $contenido = (string) $respuesta->getContent();
        $json = json_decode($contenido, true);

        if ($estado >= 400) {
            $errores = is_array($json['errors'] ?? null) ? ' '.json_encode($json['errors'], JSON_UNESCAPED_UNICODE) : '';
            $detalle = isset($json['detalle']) && $json['detalle'] ? ' Detalle: '.$json['detalle'] : '';
            throw new RuntimeException("{$metodo} /api/{$uri} como {$usuario->username} ({$rol}) respondió {$estado}: "
                .($json['message'] ?? mb_substr($contenido, 0, 300)).$errores.$detalle);
        }

        return is_array($json) ? $json : [];
    }

    /** Borra los tokens que creo la siembra (nadie queda con sesion abierta). */
    public function cerrarSesiones(): int
    {
        $this->tokens = [];

        return \App\Models\PersonalAccessToken::where('name', self::NOMBRE_TOKEN)->delete();
    }
}
