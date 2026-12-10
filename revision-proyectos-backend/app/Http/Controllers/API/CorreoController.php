<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Services\Actividad;
use App\Services\Configuracion;
use App\Services\CorreoSistema;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Correo de envio (SMTP). Solo superadministrador: el modulo es solo_superadmin.
 */
class CorreoController extends Controller
{
    private const CLAVES = ['activo', 'host', 'puerto', 'cifrado', 'usuario', 'password', 'remitente_correo', 'remitente_nombre'];

    public function show(): JsonResponse
    {
        $valores = [];
        foreach (self::CLAVES as $clave) {
            $valores[$clave] = $clave === 'password' ? null : Configuracion::valor("correo.$clave");
        }

        return response()->json([
            'valores' => $valores,
            'tiene_password' => Configuracion::crudo('correo.password') !== null,
            'envio_actual' => Configuracion::valor('correo.activo', false)
                ? 'Se usa el servidor configurado en esta pantalla.'
                : 'Se usa el envío del archivo .env del servidor ('.config('mail.default').').',
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'activo' => ['required', 'boolean'],
            'host' => ['nullable', 'required_if:activo,true', 'string', 'max:150'],
            'puerto' => ['nullable', 'required_if:activo,true', 'integer', 'min:1', 'max:65535'],
            'cifrado' => ['required', Rule::in(['tls', 'ssl', 'ninguno'])],
            'usuario' => ['nullable', 'string', 'max:150'],
            'password' => ['nullable', 'string', 'max:255'],
            'remitente_correo' => ['nullable', 'required_if:activo,true', 'email', 'max:150'],
            'remitente_nombre' => ['nullable', 'string', 'max:120'],
        ], [
            'host.required_if' => 'Para activar el envío ingrese el servidor SMTP.',
            'puerto.required_if' => 'Para activar el envío ingrese el puerto.',
            'remitente_correo.required_if' => 'Para activar el envío ingrese el correo del remitente.',
        ], [
            'host' => 'servidor SMTP',
            'puerto' => 'puerto',
            'cifrado' => 'cifrado',
            'usuario' => 'usuario SMTP',
            'password' => 'contraseña SMTP',
            'remitente_correo' => 'correo del remitente',
            'remitente_nombre' => 'nombre del remitente',
        ]);

        if ($datos['activo'] && ! empty($datos['usuario']) && empty($datos['password']) && Configuracion::crudo('correo.password') === null) {
            throw ValidationException::withMessages(['password' => 'Ingrese la contraseña del usuario SMTP.']);
        }

        $valores = collect($datos)->mapWithKeys(fn ($v, $k) => ["correo.$k" => $v])->all();
        [$antes, $despues] = Configuracion::guardar($valores, $request->user()->id);
        if ($despues) {
            Actividad::registrar('correo', 'editar', 'Editó el correo de envío', null, $antes, $despues);
        }

        return response()->json(['message' => $despues ? 'Correo de envío guardado. Envíe un correo de prueba para comprobarlo.' : 'No hay cambios que guardar.']);
    }

    public function prueba(Request $request): JsonResponse
    {
        $datos = $request->validate(['destino' => ['required', 'email', 'max:150']], [], ['destino' => 'correo de destino']);

        $configurado = CorreoSistema::aplicar();
        $sistema = Configuracion::valor('institucion.nombre_sistema', config('app.name'));

        try {
            Mail::raw(
                "Este es un correo de prueba de {$sistema}.\n\nSi lo recibió, el correo de envío está bien configurado.\n\nEnviado por: ".$request->user()->nombre_completo,
                fn ($m) => $m->to($datos['destino'])->subject("Correo de prueba - {$sistema}")
            );
        } catch (Throwable $e) {
            Actividad::registrar('correo', 'prueba', 'Correo de prueba fallido a '.$datos['destino'], null, null, ['error' => mb_substr($e->getMessage(), 0, 300)]);

            $tecnico = $e->getMessage();
            $motivo = match (true) {
                str_contains($tecnico, 'Connection could not be established') => 'No se pudo conectar con el servidor de correo. Revise el servidor, el puerto y el cifrado.',
                str_contains($tecnico, 'Failed to authenticate') || str_contains($tecnico, '535') => 'El servidor de correo rechazó el usuario o la contraseña.',
                str_contains($tecnico, 'certificate') || str_contains($tecnico, 'SSL') => 'Falló la conexión segura. Pruebe con otro cifrado (TLS o SSL) o con el puerto que indique su proveedor.',
                default => 'No se pudo enviar el correo de prueba.',
            };

            return response()->json([
                'message' => $motivo.' Detalle del servidor: '.mb_substr($tecnico, 0, 250),
            ], 422);
        }

        Actividad::registrar('correo', 'prueba', 'Envió un correo de prueba a '.$datos['destino']);

        return response()->json([
            'message' => $configurado
                ? 'Correo de prueba enviado a '.$datos['destino'].'. Revise la bandeja de entrada y la de spam.'
                : 'El envío está desactivado en esta pantalla: el correo se procesó con la configuración del archivo .env ('.config('mail.default').'), que en un equipo local solo lo guarda en el registro.',
        ]);
    }
}
