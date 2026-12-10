<?php

use App\Exceptions\RegistroEnPapeleraException;
use App\Http\Middleware\BloqueoIp;
use App\Http\Middleware\NoContraparte;
use App\Http\Middleware\VerificarPermiso;
use App\Http\Middleware\VerificarSesion;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'permiso' => VerificarPermiso::class,
            'sesion' => VerificarSesion::class,
            'no_contraparte' => NoContraparte::class,
        ]);
        $middleware->throttleApi('api');
        // Para solicitudes no autenticadas en API, nunca redirigir a rutas web inexistentes.
        $middleware->redirectGuestsTo(fn () => null);
        // Las IP bloqueadas no llegan a ninguna ruta de la API.
        $middleware->api(prepend: [BloqueoIp::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Avisos esperados (duplicado en la Papelera): se responden, pero no se guardan como error.
        $exceptions->dontReport([RegistroEnPapeleraException::class]);

        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Respuestas de error de la API siempre en espanol y con el motivo real.
        $exceptions->render(function (Throwable $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            if ($e instanceof ValidationException) {
                $errores = $e->errors();

                return response()->json([
                    'message' => collect($errores)->flatten()->first() ?: 'Revise los datos ingresados.',
                    'errors' => $errores,
                ], 422);
            }

            if ($e instanceof AuthenticationException) {
                return response()->json([
                    'message' => 'Su sesión expiró o no ha iniciado sesión. Ingrese nuevamente.',
                    'codigo' => 'NO_AUTENTICADO',
                ], 401);
            }

            if ($e instanceof ThrottleRequestsException) {
                $segundos = (int) ($e->getHeaders()['Retry-After'] ?? 60);

                return response()->json([
                    'message' => "Demasiadas solicitudes seguidas. Espere {$segundos} segundos e intente de nuevo.",
                    'reintentar_en' => $segundos,
                ], 429, $e->getHeaders());
            }

            if ($e instanceof QueryException && ($e->errorInfo[0] ?? null) === '23000') {
                return response()->json([
                    'message' => 'No se pudo guardar porque el dato ya existe o está relacionado con otros registros.',
                    'detalle' => config('app.debug') ? $e->getMessage() : null,
                ], 409);
            }

            if ($e instanceof NotFoundHttpException) {
                $esModelo = $e->getPrevious() instanceof ModelNotFoundException;

                $mensaje = match (true) {
                    $esModelo => 'El registro solicitado no existe o fue enviado a la Papelera.',
                    // abort(404, '...') desde un controlador trae su propio motivo.
                    $e->getMessage() !== '' && ! str_starts_with($e->getMessage(), 'The route') => $e->getMessage(),
                    default => 'La dirección solicitada no existe en el servidor.',
                };

                return response()->json(['message' => $mensaje], 404);
            }

            if ($e instanceof HttpExceptionInterface) {
                $estado = $e->getStatusCode();
                $porDefecto = [
                    403 => 'No tiene permiso para realizar esta acción.',
                    405 => 'La operación solicitada no está permitida.',
                    419 => 'La página expiró. Recárguela e intente de nuevo.',
                    503 => 'El sistema está en mantenimiento. Intente nuevamente en unos minutos.',
                ];

                return response()->json([
                    'message' => $e->getMessage() ?: ($porDefecto[$estado] ?? 'No se pudo completar la solicitud.'),
                ], $estado, $e->getHeaders());
            }

            report($e);

            return response()->json([
                'message' => 'Ocurrió un error inesperado en el servidor. Si el problema continúa, comuníquese con el administrador.',
                'detalle' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        });
    })->create();
