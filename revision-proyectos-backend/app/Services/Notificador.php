<?php

namespace App\Services;

use App\Models\Notificacion;
use App\Models\NotificacionPreferencia;
use App\Models\Proyecto;
use App\Models\ProyectoIntegrante;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

/**
 * Crea notificaciones y, segun la preferencia de cada persona, envia el correo.
 *
 * Los correos se envian al terminar la respuesta HTTP (la persona no espera)
 * o en el momento si se llama desde un comando. Si el correo falla, la
 * notificacion igual queda en el sistema.
 */
class Notificador
{
    /** Correos pendientes de esta peticion: ids de notificaciones. */
    private static array $pendientes = [];

    private static bool $registrado = false;

    /**
     * @param  iterable<int|User>|int|User  $destinatarios
     * @param  string|null  $clave  Si se indica, no se repite el aviso con esa clave para la misma persona.
     * @return int Cantidad de notificaciones creadas
     */
    public static function enviar(iterable|int|User $destinatarios, string $tipo, string $titulo, ?string $mensaje = null,
        ?string $url = null, ?Proyecto $proyecto = null, ?string $clave = null, bool $incluirActor = false): int
    {
        $ids = collect(is_iterable($destinatarios) ? $destinatarios : [$destinatarios])
            ->map(fn ($d) => $d instanceof User ? $d->id : (int) $d)
            ->filter()->unique();

        // Quien hace la accion no se notifica a si mismo.
        $actor = auth()->id();
        if ($actor && ! $incluirActor) {
            $ids = $ids->reject(fn ($id) => $id === $actor);
        }
        if ($ids->isEmpty()) {
            return 0;
        }

        $usuarios = User::whereIn('id', $ids)->where('estado', 'activo')->get(['id', 'email', 'nombres', 'apellidos']);
        $creadas = 0;

        foreach ($usuarios as $usuario) {
            if ($clave && Notificacion::withTrashed()->where('user_id', $usuario->id)->where('clave', $clave)->exists()) {
                continue;
            }
            $notificacion = Notificacion::create([
                'user_id' => $usuario->id,
                'tipo' => $tipo,
                'titulo' => mb_substr($titulo, 0, 200),
                'mensaje' => $mensaje ? mb_substr($mensaje, 0, 500) : null,
                'url' => $url,
                'proyecto_id' => $proyecto?->id,
                'clave' => $clave,
            ]);
            $creadas++;

            if ($usuario->email && self::quiereCorreo($usuario->id, $tipo)) {
                self::programarCorreo($notificacion->id);
            }
        }

        return $creadas;
    }

    /** Integrantes vigentes del proyecto; tipo = 'jefe' | 'consultor' | null (todos). */
    public static function equipo(Proyecto $proyecto, ?string $tipo = null): Collection
    {
        return $proyecto->integrantes()->when($tipo, fn ($q) => $q->where('tipo', $tipo))->pluck('user_id');
    }

    /** Personas con perfil de administrador activo, y los superadministradores. */
    public static function administradores(): Collection
    {
        return User::where('estado', 'activo')
            ->where(fn ($q) => $q->where('es_superadmin', true)
                ->orWhereHas('roles', fn ($r) => $r->where('slug', 'administrador')->where('activo', true)))
            ->pluck('id');
    }

    public static function quiereCorreo(int $userId, string $tipo): bool
    {
        $preferencia = NotificacionPreferencia::where('user_id', $userId)->where('tipo', $tipo)->value('por_correo');

        return $preferencia === null ? (bool) config("notificaciones.tipos.{$tipo}.2", false) : (bool) $preferencia;
    }

    /** Nombre visible de un tipo, con las etiquetas de rol vigentes. */
    public static function nombreTipo(string $tipo): string
    {
        return strtr((string) config("notificaciones.tipos.{$tipo}.0", $tipo), [
            ':jefe' => mb_strtolower(etiqueta('rol.jefe')),
            ':consultor' => mb_strtolower(etiqueta('rol.consultor')),
            ':contraparte' => mb_strtolower(etiqueta('rol.contraparte')),
        ]);
    }

    private static function programarCorreo(int $notificacionId): void
    {
        if (app()->runningInConsole() && ! app()->runningUnitTests()) {
            self::enviarCorreos([$notificacionId]);

            return;
        }

        self::$pendientes[] = $notificacionId;
        if (! self::$registrado) {
            self::$registrado = true;
            app()->terminating(function () {
                $ids = self::$pendientes;
                self::$pendientes = [];
                self::enviarCorreos($ids);
            });
        }
    }

    /** Envia los correos de las notificaciones indicadas (una por persona). */
    /** Datos de la institucion para la cabecera y el pie de los correos. */
    public static function institucionCorreo(): array
    {
        return [
            'nombre' => Configuracion::valor('institucion.nombre'),
            'sistema' => Configuracion::valor('institucion.nombre_sistema'),
            'sigla' => Configuracion::valor('institucion.sigla'),
            'color' => Configuracion::valor('apariencia.color_primario', '#1d4f91'),
        ];
    }

    public static function enviarCorreos(array $ids): void
    {
        if (! $ids) {
            return;
        }
        CorreoSistema::aplicar();

        Notificacion::with(['usuario:id,email,nombres,apellidos,username', 'proyecto:id,codigo,titulo'])->whereIn('id', $ids)->whereNull('correo_enviado_at')
            ->get()->each(function (Notificacion $n) {
                if (! $n->usuario?->email) {
                    return;
                }
                try {
                    $plantillaCodigo = match (true) {
                        $n->tipo === 'proyecto_asignado' => 'proyecto_asignado',
                        str_starts_with($n->tipo, 'entregable_') => 'entregable_aviso',
                        in_array($n->tipo, ['cuenta_bloqueada', 'ip_bloqueada', 'seguridad_cuenta', 'sesion_soporte']) => 'seguridad_alerta',
                        default => 'notificacion_general',
                    };
                    // Plantilla apagada: el aviso queda en el sistema, pero sin correo.
                    if (! PlantillaCorreoService::activa($plantillaCodigo)) {
                        return;
                    }
                    $cargo = $n->proyecto && $n->tipo === 'proyecto_asignado'
                        ? ProyectoIntegrante::where('proyecto_id', $n->proyecto_id)->where('user_id', $n->user_id)->latest('id')->value('cargo')
                        : null;

                    $datos = [
                        '{nombres}' => $n->usuario->nombres,
                        '{apellidos}' => $n->usuario->apellidos,
                        '{usuario}' => $n->usuario->username ?? '',
                        '{titulo}' => $n->titulo,
                        '{mensaje}' => $n->mensaje ?? '',
                        '{proyecto}' => $n->proyecto ? ($n->proyecto->codigo.' · '.$n->proyecto->titulo) : '',
                        '{rol_proyecto}' => $cargo ? ProyectoIntegrante::nombreCargo($cargo) : 'Integrante del equipo',
                        '{entregable}' => $n->titulo,
                        '{estado}' => self::nombreTipo($n->tipo),
                        '{motivo}' => $n->titulo,
                        '{detalle}' => $n->mensaje ?? '',
                        '{enlace}' => $n->url ? rtrim((string) config('app.frontend_url'), '/').$n->url : rtrim((string) config('app.frontend_url'), '/'),
                        '{preferencias}' => rtrim((string) config('app.frontend_url'), '/').'/notificaciones?pestana=preferencias',
                    ];

                    $res = PlantillaCorreoService::renderizar($plantillaCodigo, $datos);
                    $enviado = Mail::html($res['html'], fn ($m) => $m->to($n->usuario->email, $n->usuario->nombre_completo)->subject($res['asunto']));

                    // null = un listener cancelo el envio (por ejemplo, la siembra de datos demo): no se marca como enviado.
                    if ($enviado !== null) {
                        $n->forceFill(['correo_enviado_at' => now()])->saveQuietly();
                    }
                } catch (Throwable $e) {
                    Log::warning('No se pudo enviar el correo de la notificación '.$n->id.': '.$e->getMessage());
                }
            });
    }
}
