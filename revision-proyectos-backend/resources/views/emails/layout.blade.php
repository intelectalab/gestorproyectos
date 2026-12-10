<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{ $asunto ?? 'Notificación del sistema' }}</title>
    <!--[if mso]>
    <noscript>
        <xml>
            <o:OfficeDocumentSettings>
                <o:PixelsPerInch>96</o:PixelsPerInch>
            </o:OfficeDocumentSettings>
        </xml>
    </noscript>
    <![endif]-->
    <style>
        body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
        table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
        img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
        body { margin: 0; padding: 0; width: 100% !important; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; }
        .contenido-correo p { margin: 0 0 14px 0; line-height: 1.6; font-size: 15px; }
        .contenido-correo h1, .contenido-correo h2, .contenido-correo h3 { margin: 0 0 12px 0; color: #0f172a; font-weight: 700; }
        .contenido-correo ul, .contenido-correo ol { margin: 0 0 14px 0; padding-left: 24px; line-height: 1.6; }
        .contenido-correo li { margin-bottom: 6px; }
        .contenido-correo table { width: 100%; border-collapse: collapse; margin: 16px 0; }
        .contenido-correo th, .contenido-correo td { border: 1px solid #e2e8f0; padding: 8px 12px; text-align: left; font-size: 14px; }
        .contenido-correo th { background-color: #f8fafc; font-weight: 600; }
        .contenido-correo blockquote { border-left: 4px solid {{ $institucion['color'] ?? '#1D4F91' }}; margin: 16px 0; padding: 8px 16px; background-color: #f8fafc; color: #475569; font-style: italic; }
        @media only screen and (max-width: 620px) {
            .tabla-contenedor { width: 100% !important; border-radius: 0 !important; }
            .celda-cuerpo { padding: 20px 16px !important; }
            .celda-cabecera { padding: 16px !important; }
        }
    </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f1f5f9; padding: 32px 12px;">
        <tr>
            <td align="center">
                <!-- CONTENEDOR PRINCIPAL -->
                <table role="presentation" class="tabla-contenedor" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 580px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05);">
                    
                    <!-- FRANJA Y CABECERA INSTITUCIONAL (logo y color principal) -->
                    <tr>
                        <td style="height: 6px; line-height: 6px; font-size: 0; background-color: {{ $institucion['color'] ?? '#1D4F91' }};">&nbsp;</td>
                    </tr>
                    <tr>
                        <td class="celda-cabecera" style="padding: 18px 28px; background-color: #ffffff; border-bottom: 1px solid #e2e8f0;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                    @if (! empty($institucion['logo']))
                                        <td width="1" style="padding-right: 14px; vertical-align: middle;">
                                            <img src="{{ $institucion['logo'] }}" alt="{{ $institucion['sigla'] ?? '' }}" height="40" style="display: block; height: 40px; width: auto; max-width: 160px;">
                                        </td>
                                    @endif
                                    <td style="vertical-align: middle;">
                                        <div style="font-size: 18px; font-weight: 800; color: {{ $institucion['color'] ?? '#1D4F91' }}; letter-spacing: -0.02em;">
                                            {{ $institucion['sigla'] ?? 'SISTEMA' }}
                                        </div>
                                        <div style="font-size: 12px; font-weight: 500; color: #64748b; margin-top: 2px;">
                                            {{ $institucion['sistema'] ?? 'Plataforma de Gestión y Revisión de Proyectos' }}
                                        </div>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- CUERPO PRINCIPAL DEL CORREO -->
                    <tr>
                        <td class="celda-cuerpo" style="padding: 28px 28px 24px 28px; color: #1e293b; font-size: 15px; line-height: 1.6;">
                            <div class="contenido-correo">
                                {!! $cuerpo_html !!}
                            </div>
                        </td>
                    </tr>

                    <!-- PIE DE PAGINA -->
                    <tr>
                        <td style="padding: 18px 28px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; line-height: 1.5; color: #64748b; text-align: left;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                    <td>
                                        <div style="font-weight: 600; color: #475569; margin-bottom: 4px;">
                                            {{ $institucion['nombre'] ?? 'Institución' }}
                                        </div>
                                        @php
                                            $datosPie = array_filter([$institucion['direccion'] ?? null, ! empty($institucion['telefono']) ? 'Teléfono: '.$institucion['telefono'] : null]);
                                        @endphp
                                        @if ($datosPie)
                                            <div style="color: #64748b; margin-bottom: 4px;">{{ implode(' · ', $datosPie) }}</div>
                                        @endif
                                        @if (! empty($institucion['correo']) || ! empty($institucion['sitio_web']))
                                            <div style="margin-bottom: 6px;">
                                                @if (! empty($institucion['correo']))
                                                    <a href="mailto:{{ $institucion['correo'] }}" style="color: {{ $institucion['color'] ?? '#1D4F91' }}; text-decoration: none;">{{ $institucion['correo'] }}</a>
                                                @endif
                                                @if (! empty($institucion['correo']) && ! empty($institucion['sitio_web'])) &nbsp;·&nbsp; @endif
                                                @if (! empty($institucion['sitio_web']))
                                                    <a href="{{ $institucion['sitio_web'] }}" style="color: {{ $institucion['color'] ?? '#1D4F91' }}; text-decoration: none;">{{ preg_replace('#^https?://#', '', rtrim($institucion['sitio_web'], '/')) }}</a>
                                                @endif
                                            </div>
                                        @endif
                                        <div style="color: #94a3b8; font-size: 11px;">
                                            Este es un correo automático generado por el sistema. Por favor no responda directamente a esta dirección.
                                        </div>
                                        @if (!empty($enlace_preferencias))
                                            <div style="margin-top: 8px; font-size: 11px;">
                                                <a href="{{ $enlace_preferencias }}" style="color: {{ $institucion['color'] ?? '#1D4F91' }}; text-decoration: underline;">
                                                    Gestionar mis preferencias de notificaciones
                                                </a>
                                            </div>
                                        @endif
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                </table>
                <!-- /CONTENEDOR PRINCIPAL -->
                
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 580px; margin-top: 16px;">
                    <tr>
                        <td align="center" style="font-size: 11px; color: #94a3b8;">
                            &copy; {{ date('Y') }} {{ $institucion['nombre'] ?? 'Sistema' }}. Todos los derechos reservados.
                        </td>
                    </tr>
                </table>

            </td>
        </tr>
    </table>
</body>
</html>
