<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <title>{{ $reporte['titulo'] }}</title>
    <style>
        @page { margin: 1.4cm 1.2cm 1.6cm 1.2cm; }
        body { font-family: DejaVu Sans, sans-serif; font-size: 8px; color: #1e293b; }
        h1 { font-size: 14px; margin: 0; color: {{ $color }}; }
        .sub { font-size: 9px; color: #64748b; margin: 2px 0 10px 0; }
        table { width: 100%; border-collapse: collapse; }
        th { background: {{ $color }}; color: #fff; text-align: left; padding: 4px 4px; font-size: 8px; }
        td { padding: 3px 4px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
        tr { page-break-inside: avoid; }
        tr:nth-child(even) td { background: #f8fafc; }
        .num { text-align: right; white-space: nowrap; }
        .pie { position: fixed; bottom: -1.1cm; left: 0; right: 0; font-size: 7px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 3px; }
        .pie .derecha { float: right; }
        .aviso { color: #b45309; font-size: 9px; margin-bottom: 6px; }
        .cabecera { width: 100%; border-collapse: collapse; border-bottom: 1.5px solid {{ $color }}; margin-bottom: 8px; }
        .cabecera td { vertical-align: middle; padding: 0 0 6px 0; background: none; border: 0; }
        .cabecera .logo { max-height: 38px; max-width: 150px; }
        .cabecera .sigla { font-size: 14px; font-weight: bold; color: {{ $color }}; }
        .cabecera .institucion { font-size: 10px; font-weight: bold; text-align: right; }
        .cabecera .sistema { font-size: 8px; color: #64748b; text-align: right; }
    </style>
</head>
<body>
    @include('pdf._franjas', ['marca' => $marca ?? null, 'm' => [1.4, 1.2, 1.6]])
    @if (! empty($marca))
        <table class="cabecera">
            <tr>
                <td style="width: 30%">
                    @if ($marca['logo'])<img class="logo" src="{{ $marca['logo'] }}" alt="Logo">@else<span class="sigla">{{ $marca['sigla'] }}</span>@endif
                </td>
                <td>
                    <div class="institucion">{{ $marca['nombre'] }}</div>
                    <div class="sistema">{{ $marca['sistema'] }}</div>
                </td>
            </tr>
        </table>
    @endif
    <div class="pie"><span class="derecha">{{ $reporte['total'] }} registro(s) · Generado el {{ $generado }}</span>{{ $pie ?: $institucion }}</div>
    <h1>{{ $reporte['titulo'] }}</h1>
    <p class="sub">{{ $institucion }} · {{ $sistema }} · {{ $filtros }}</p>
    @if ($reporte['recortado'])
        <p class="aviso">Se muestran las primeras {{ count($reporte['filas']) }} filas de {{ $reporte['total'] }}. Use filtros o exporte a Excel.</p>
    @endif
    <table>
        <thead>
            <tr>@foreach ($reporte['columnas'] as $c)<th class="{{ in_array($c[2], ['numero', 'porcentaje']) ? 'num' : '' }}">{{ $c[1] }}</th>@endforeach</tr>
        </thead>
        <tbody>
            @forelse ($reporte['filas'] as $fila)
                <tr>
                    @foreach ($reporte['columnas'] as $c)
                        @php $v = $fila[$c[0]] ?? null; @endphp
                        <td class="{{ in_array($c[2], ['numero', 'porcentaje']) ? 'num' : '' }}">
                            @if ($v === null || $v === '') —
                            @elseif ($c[2] === 'fecha') {{ \Carbon\Carbon::parse($v)->format('d/m/Y') }}
                            @elseif ($c[2] === 'porcentaje') {{ rtrim(rtrim(number_format((float) $v, 1, '.', ','), '0'), '.') }} %
                            @elseif ($c[2] === 'numero' && is_numeric($v)) {{ rtrim(rtrim(number_format((float) $v, 2, '.', ','), '0'), '.') }}
                            @else {{ $v }}
                            @endif
                        </td>
                    @endforeach
                </tr>
            @empty
                <tr><td colspan="{{ count($reporte['columnas']) }}">No hay registros con estos filtros.</td></tr>
            @endforelse
        </tbody>
    </table>
</body>
</html>
