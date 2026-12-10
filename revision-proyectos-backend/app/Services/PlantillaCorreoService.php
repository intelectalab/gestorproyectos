<?php

namespace App\Services;

use App\Models\PlantillaCorreo;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\View;
use Throwable;

class PlantillaCorreoService
{
    /**
     * Datos estándar de la institución para inyectar en todas las plantillas.
     */
    public static function datosInstitucion(): array
    {
        return [
            'nombre' => Configuracion::valor('institucion.nombre', config('app.name')),
            'sistema' => Configuracion::valor('institucion.nombre_sistema', config('app.name')),
            'sigla' => Configuracion::valor('institucion.sigla', 'SISTEMA'),
            'color' => Personalizacion::color(),
            // Cabecera y pie comunes de todos los correos (layout emails.layout).
            'logo' => \App\Http\Controllers\API\ConfiguracionController::urlLogo(),
            'direccion' => Configuracion::valor('institucion.direccion'),
            'telefono' => Configuracion::valor('institucion.telefono'),
            'correo' => Configuracion::valor('institucion.correo'),
            'sitio_web' => Configuracion::valor('portal.sitio_web'),
        ];
    }

    /**
     * Una plantilla apagada significa que ese correo no se envia (la notificacion igual
     * queda en el sistema). Las obligatorias siempre se envian.
     */
    public static function activa(string $codigo): bool
    {
        if (in_array($codigo, PlantillaCorreo::OBLIGATORIAS, true)) {
            return true;
        }

        return (bool) (PlantillaCorreo::obtener($codigo)?->activo ?? true);
    }

    /**
     * Procesa y renderiza una plantilla con sus variables y su contenedor maestro HTML.
     *
     * @return array{asunto: string, html: string, plantilla: PlantillaCorreo|null}
     */
    public static function renderizar(string $codigo, array $datos = []): array
    {
        $plantilla = PlantillaCorreo::obtener($codigo);
        $institucion = self::datosInstitucion();

        // Variables automáticas institucionales
        $variables = array_merge([
            '{sistema}' => $institucion['sistema'],
            '{institucion}' => $institucion['nombre'],
            '{sigla}' => $institucion['sigla'],
        ], $datos);

        $asuntoBruto = $plantilla?->asunto ?? ('Notificación de '.$institucion['sistema']);
        $htmlBruto = $plantilla?->contenido_html ?? '<p>Notificación del sistema.</p>';

        $asunto = self::reemplazarVariables($asuntoBruto, $variables);
        // En el cuerpo los datos van escapados: un titulo o un nombre no puede inyectar HTML.
        $cuerpoHtml = self::reemplazarVariables($htmlBruto, $variables, true);

        $enlacePreferencias = $datos['{preferencias}'] ?? (rtrim((string) config('app.frontend_url'), '/').'/notificaciones?pestana=preferencias');

        $htmlCompleto = View::make('emails.layout', [
            'asunto' => $asunto,
            'cuerpo_html' => $cuerpoHtml,
            'institucion' => $institucion,
            'enlace_preferencias' => $enlacePreferencias,
        ])->render();

        return [
            'asunto' => $asunto,
            'html' => $htmlCompleto,
            'plantilla' => $plantilla,
        ];
    }

    /**
     * Genera una vista previa a partir de texto y HTML en borrador con datos de ejemplo.
     */
    public static function vistaPrevia(string $asunto, string $contenidoHtml, ?string $codigo = null): array
    {
        $institucion = self::datosInstitucion();
        $variablesEjemplo = [
            '{sistema}' => $institucion['sistema'],
            '{institucion}' => $institucion['nombre'],
            '{sigla}' => $institucion['sigla'],
            '{nombres}' => 'Juan Carlos',
            '{apellidos}' => 'Pérez Quispe',
            '{usuario}' => 'jperez',
            '{password_temporal}' => 'Clave#2026!',
            '{enlace}' => rtrim((string) config('app.frontend_url'), '/').'/panel',
            '{enlace_login}' => rtrim((string) config('app.frontend_url'), '/').'/login',
            '{minutos}' => '60',
            '{titulo}' => 'Se aprobó la Fase 2 del proyecto',
            '{mensaje}' => 'La revisión de los entregables fue completada exitosamente sin observaciones pendientes.',
            '{proyecto}' => 'PIA-2026-0001 · Modernización del Sistema de Salud',
            '{rol_proyecto}' => 'Jefe de Proyecto Principal',
            '{entregable}' => 'Informe de Diagnóstico Inicial',
            '{estado}' => 'Observado para corrección',
            '{fecha_limite}' => date('d/m/Y'),
            '{motivo}' => 'Múltiples intentos fallidos de acceso',
            '{detalle}' => 'Se registraron 5 intentos fallidos desde la IP 190.234.12.89 hoy a las 14:35.',
            '{preferencias}' => rtrim((string) config('app.frontend_url'), '/').'/notificaciones?pestana=preferencias',
        ];

        // Si tenemos la plantilla, agregamos los ejemplos definidos en ella
        if ($codigo && isset(PlantillaCorreo::PREDETERMINADAS[$codigo]['variables'])) {
            foreach (PlantillaCorreo::PREDETERMINADAS[$codigo]['variables'] as $v) {
                if (! empty($v['ejemplo'])) {
                    $variablesEjemplo[$v['clave']] = $v['ejemplo'];
                }
            }
        }

        $asuntoProcesado = self::reemplazarVariables($asunto, $variablesEjemplo);
        $cuerpoProcesado = self::reemplazarVariables($contenidoHtml, $variablesEjemplo, true);

        $htmlCompleto = View::make('emails.layout', [
            'asunto' => $asuntoProcesado,
            'cuerpo_html' => $cuerpoProcesado,
            'institucion' => $institucion,
            'enlace_preferencias' => $variablesEjemplo['{preferencias}'],
        ])->render();

        return [
            'asunto' => $asuntoProcesado,
            'html' => $htmlCompleto,
        ];
    }

    /**
     * Envía un correo utilizando una plantilla preconfigurada.
     */
    public static function enviar(string|array $destinatario, string $codigo, array $datos = []): bool
    {
        CorreoSistema::aplicar();
        $render = self::renderizar($codigo, $datos);

        try {
            Mail::html($render['html'], function ($m) use ($destinatario, $render) {
                if (is_array($destinatario)) {
                    $m->to($destinatario['email'], $destinatario['nombre'] ?? null);
                } else {
                    $m->to($destinatario);
                }
                $m->subject($render['asunto']);
            });

            return true;
        } catch (Throwable $e) {
            Log::warning("Error al enviar correo con plantilla '{$codigo}': ".$e->getMessage());

            return false;
        }
    }

    private static function reemplazarVariables(string $texto, array $variables, bool $escapar = false): string
    {
        // Aseguramos que todas las claves tengan llaves {}
        $mapa = [];
        foreach ($variables as $clave => $valor) {
            $llave = str_starts_with($clave, '{') ? $clave : '{'.$clave.'}';
            $mapa[$llave] = $escapar ? e((string) $valor) : (string) $valor;
        }

        return strtr($texto, $mapa);
    }
}
