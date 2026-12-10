<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <title>Constancia {{ $c->codigo }}</title>
    <style>
        @page { margin: 1.2cm; }
        body { font-family: DejaVu Sans, sans-serif; color: #1e293b; font-size: 11px; }
        .marco { border: 2px solid {{ $color }}; padding: 1cm 1.4cm 0.8cm 1.4cm; position: relative; }
        .cabecera { width: 100%; }
        .logo { max-height: 56px; max-width: 190px; }
        .sigla { font-size: 20px; font-weight: bold; color: {{ $color }}; }
        .institucion { font-size: 12px; font-weight: bold; text-align: right; }
        h1 { text-align: center; font-size: 21px; color: {{ $color }}; margin: 18px 0 6px 0; }
        .codigo { text-align: center; font-size: 11px; color: #64748b; letter-spacing: 1px; }
        .texto { font-size: 13px; line-height: 1.7; text-align: justify; margin: 18px 0 12px 0; }
        .equipo { width: 100%; font-size: 11px; }
        .equipo td { vertical-align: top; padding: 2px 0; }
        .anulada { position: absolute; top: 7cm; left: 0; right: 0; text-align: center; font-size: 60px; color: #dc2626; opacity: 0.25; font-weight: bold; }
        .pie { width: 100%; margin-top: 28px; }
        .pie td { vertical-align: bottom; }
        .firma { text-align: center; font-size: 11px; }
        .linea { border-top: 1px solid #475569; width: 70%; margin: 0 auto 4px auto; }
        .qr { text-align: center; font-size: 8px; color: #64748b; }
        .qr img { width: 100px; height: 100px; }
        .nota { font-size: 9px; color: #94a3b8; }
        .firma-imagen { max-height: 60px; max-width: 200px; display: block; margin: 0 auto 2px auto; }
        .ejemplo { position: absolute; top: 6.5cm; left: 0; right: 0; text-align: center; font-size: 54px; color: #64748b; opacity: 0.15; font-weight: bold; }
    </style>
</head>
<body>
@include('pdf._franjas', ['marca' => $marca ?? null, 'm' => [1.2, 1.2, 1.2]])
<div class="marco">
    @if ($c->estado === 'anulada')
        <div class="anulada">ANULADA</div>
    @endif
    @if (! empty($ejemplo))
        <div class="ejemplo">VISTA PREVIA</div>
    @endif
    <table class="cabecera">
        <tr>
            <td>@if ($logo)<img class="logo" src="{{ $logo }}" alt="Logo">@else<span class="sigla">{{ $sigla }}</span>@endif</td>
            <td class="institucion">{{ $d['institucion'] ?? '' }}</td>
        </tr>
    </table>

    <h1>{{ $d['titulo_constancia'] ?? 'Constancia' }}</h1>
    <div class="codigo">{{ $c->codigo }}</div>

    @php
        $fecha = fn ($f) => $f ? \Carbon\Carbon::parse($f)->format('d/m/Y') : null;
        $persona = $d['integrante'] ?? null;
    @endphp
    @if ($persona)
    <p class="texto">
        Se deja constancia de que <b>{{ $persona['nombre'] }}</b> participó como <b>{{ mb_strtolower($persona['cargo']) }}</b>
        en el proyecto <b>{{ $d['titulo'] ?? '' }}</b>, código {{ $d['proyecto_codigo'] ?? '' }}, ejecutado con <b>{{ $d['entidad'] ?? '' }}</b>,
        @if ($persona['desde']) desde el {{ $fecha($persona['desde']) }} @endif
        {{ $persona['hasta'] ? 'hasta el '.$fecha($persona['hasta']) : 'hasta su culminación' }}.
        El proyecto culminó satisfactoriamente todas las fases del proceso de investigación.
    </p>
    @else
    <p class="texto">
        Se deja constancia de que el proyecto <b>{{ $d['titulo'] ?? '' }}</b>, código {{ $d['proyecto_codigo'] ?? '' }},
        ejecutado con <b>{{ $d['entidad'] ?? '' }}</b>
        @if (! empty($d['fecha_inicio'])) del {{ \Carbon\Carbon::parse($d['fecha_inicio'])->format('d/m/Y') }} al {{ \Carbon\Carbon::parse($d['fecha_fin'])->format('d/m/Y') }}, @endif
        @php
            $nota = $c->nota_final !== null ? ' con una calificación final de <b>'.number_format($c->nota_final, 2).'</b>'
                .(! empty($d['escala_max']) ? ' sobre '.rtrim(rtrim(number_format((float) $d['escala_max'], 2), '0'), '.') : '') : '';
        @endphp
        culminó satisfactoriamente todas las fases del proceso de investigación{!! $nota !!}.
    </p>
    @endif

    <table class="equipo">
        @if (! $persona)
        @foreach ($d['jefes'] ?? [] as $j)
            <tr><td style="width: 28%; color: #64748b;">{{ $j['cargo'] }}</td><td>{{ $j['nombre'] }}</td></tr>
        @endforeach
        @foreach ($d['consultores'] ?? [] as $j)
            <tr><td style="width: 28%; color: #64748b;">{{ $j['cargo'] }}</td><td>{{ $j['nombre'] }}</td></tr>
        @endforeach
        @endif
        <tr><td style="color: #64748b;">Emitida</td><td>{{ $c->emitida_at->format('d/m/Y') }}</td></tr>
    </table>

    <table class="pie">
        <tr>
            <td style="width: 30%"></td>
            <td class="firma" style="width: 40%">
                @if (! empty($firma))<img class="firma-imagen" src="{{ $firma }}" alt="Firma">@endif
                <div class="linea"></div>
                {{ $d['firmante_nombre'] ?? '' }}<br>
                <span class="nota">{{ $d['firmante_cargo'] ?? '' }}</span>
            </td>
            <td class="qr" style="width: 30%">
                <img src="{{ $qr }}" alt="QR de verificación"><br>
                Verifique esta constancia escaneando el código<br>o ingresando {{ $c->codigo }} en el portal.
                @if ($pie)<br><span class="nota">{{ $pie }}</span>@endif
            </td>
        </tr>
    </table>
</div>
</body>
</html>
