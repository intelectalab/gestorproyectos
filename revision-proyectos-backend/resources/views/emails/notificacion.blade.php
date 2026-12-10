<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $n->titulo }}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;">
                    <tr>
                        <td style="padding:16px 24px;border-bottom:2px solid {{ $institucion['color'] }};">
                            <span style="font-size:16px;font-weight:bold;color:{{ $institucion['color'] }};">{{ $institucion['sigla'] }}</span>
                            <span style="font-size:12px;color:#64748b;">&nbsp;·&nbsp;{{ $institucion['sistema'] }}</span>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:24px;">
                            <p style="margin:0 0 6px 0;font-size:13px;color:#64748b;">Hola, {{ $n->usuario->nombres }}:</p>
                            <h1 style="margin:0 0 10px 0;font-size:17px;line-height:1.35;color:#0f172a;">{{ $n->titulo }}</h1>
                            @if ($n->mensaje)
                                <p style="margin:0 0 14px 0;font-size:14px;line-height:1.5;color:#334155;">{{ $n->mensaje }}</p>
                            @endif
                            @if ($n->proyecto)
                                <p style="margin:0 0 18px 0;font-size:12px;color:#64748b;">{{ $n->proyecto->codigo }} · {{ $n->proyecto->titulo }}</p>
                            @endif
                            <a href="{{ $enlace }}" style="display:inline-block;background:{{ $institucion['color'] }};color:#ffffff;text-decoration:none;font-size:13px;font-weight:bold;padding:10px 18px;border-radius:8px;">Abrir en el sistema</a>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:14px 24px;border-top:1px solid #e2e8f0;font-size:11px;line-height:1.5;color:#94a3b8;">
                            Recibe este correo porque tiene activado este aviso. Puede cambiarlo en
                            <a href="{{ $preferencias }}" style="color:#64748b;">sus preferencias de notificación</a>.<br>
                            {{ $institucion['nombre'] }}
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
