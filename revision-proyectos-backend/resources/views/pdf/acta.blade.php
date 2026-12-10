<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <title>Acta {{ $acta->codigo }} - {{ $proyecto->codigo }}</title>
    <style>
        @page { margin: 2cm 1.8cm 2.2cm 1.8cm; }
        body { font-family: DejaVu Sans, sans-serif; font-size: 10px; color: #1e293b; line-height: 1.45; }
        .cabecera { width: 100%; border-bottom: 1.5px solid {{ $color }}; padding-bottom: 8px; margin-bottom: 14px; }
        .cabecera td { vertical-align: middle; }
        .logo { max-height: 46px; max-width: 160px; }
        .sigla { font-size: 16px; font-weight: bold; color: {{ $color }}; }
        .institucion { font-size: 11px; font-weight: bold; }
        .sistema { font-size: 9px; color: #64748b; }
        h1 { font-size: 15px; margin: 0 0 2px 0; color: #0f172a; }
        .codigo { font-size: 10px; color: #64748b; margin-bottom: 12px; }
        table.datos { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
        table.datos td { padding: 4px 6px; border: 1px solid #e2e8f0; }
        table.datos td.et { width: 26%; background: #f8fafc; color: #475569; font-weight: bold; }
        h2 { font-size: 11px; color: {{ $color }}; margin: 14px 0 6px 0; text-transform: uppercase; letter-spacing: 0.4px; }
        table.lista { width: 100%; border-collapse: collapse; }
        table.lista tr { page-break-inside: avoid; }
        table.lista th { white-space: nowrap; background: #f1f5f9; text-align: left; padding: 4px 6px; border: 1px solid #e2e8f0; font-size: 9px; color: #475569; }
        table.lista td { padding: 4px 6px; border: 1px solid #e2e8f0; vertical-align: top; }
        .contenido p { margin: 0 0 5px 0; }
        .contenido ul, .contenido ol { margin: 0 0 5px 0; padding-left: 16px; }
        .contenido table { border-collapse: collapse; width: 100%; }
        .contenido td, .contenido th { border: 1px solid #e2e8f0; padding: 3px 5px; }
        .contenido img { max-width: 100%; }
        .contenido blockquote { border-left: 2px solid #cbd5e1; margin: 0; padding-left: 8px; color: #475569; }
        .vacio { color: #94a3b8; }
        .fotos { width: 100%; border-collapse: collapse; }
        .fotos td { width: 33%; padding: 4px; text-align: center; vertical-align: top; }
        .fotos img { max-width: 100%; max-height: 150px; }
        .firmas { width: 100%; margin-top: 40px; }
        .firmas td { width: 50%; text-align: center; padding-top: 34px; }
        .linea { border-top: 1px solid #475569; width: 70%; margin: 0 auto 3px auto; }
        .pie { position: fixed; bottom: -1.4cm; left: 0; right: 0; font-size: 8px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 4px; }
        .pie .derecha { float: right; }
    </style>
</head>
<body>
    @include('pdf._franjas', ['marca' => $marca ?? null, 'm' => [2, 1.8, 2.2]])
    <div class="pie">
        <span class="derecha">Generado el {{ $generado }}</span>
        {{ $institucion['pie'] ?: $institucion['nombre'] }}
    </div>

    <table class="cabecera">
        <tr>
            <td style="width: 30%">
                @if ($institucion['logo'])
                    <img class="logo" src="{{ $institucion['logo'] }}" alt="Logo">
                @else
                    <span class="sigla">{{ $institucion['sigla'] }}</span>
                @endif
            </td>
            <td style="text-align: right">
                <div class="institucion">{{ $institucion['nombre'] }}</div>
                <div class="sistema">{{ $institucion['sistema'] }}</div>
            </td>
        </tr>
    </table>

    <h1>{{ $acta->tipo === 'visita' ? 'Acta de '.mb_strtolower(etiqueta('modulo.visitas')) : 'Acta de reunión de monitoreo' }}</h1>
    <div class="codigo">{{ $acta->codigo }} · {{ $proyecto->codigo }}</div>

    <table class="datos">
        <tr><td class="et">Proyecto</td><td>{{ $proyecto->codigo }} - {{ $proyecto->titulo }}</td></tr>
        <tr><td class="et">{{ etiqueta('termino.entidad') }}</td><td>{{ $proyecto->entidad?->razon_social }}</td></tr>
        <tr><td class="et">Fecha</td><td>{{ $acta->fecha->format('d/m/Y') }}@if ($acta->hora_inicio), de {{ substr($acta->hora_inicio, 0, 5) }}@if ($acta->hora_fin) a {{ substr($acta->hora_fin, 0, 5) }}@endif @endif</td></tr>
        @if ($acta->tipo === 'visita')
            <tr><td class="et">Tipo de visita</td><td>{{ \App\Models\Acta::TIPOS_VISITA[$acta->tipo_visita] ?? '—' }}@if ($acta->lugar) · {{ $acta->lugar }}@endif</td></tr>
        @else
            <tr><td class="et">Modalidad</td><td>{{ $modalidad }}@if ($acta->lugar) · {{ $acta->lugar }}@endif</td></tr>
        @endif
        <tr><td class="et">{{ etiqueta('cargo.jefe_principal') }}</td><td>{{ $jefe ?? '—' }}</td></tr>
    </table>

    <h2>Participantes</h2>
    <table class="lista">
        <thead><tr><th style="width: 5%">N.º</th><th>Nombre</th><th style="width: 32%">Cargo</th><th style="width: 22%">Lectura confirmada</th></tr></thead>
        <tbody>
            @foreach ($acta->participantes as $i => $p)
                <tr>
                    <td>{{ $i + 1 }}</td>
                    <td>{{ $p->nombre }}</td>
                    <td>{{ $p->cargo ?: '—' }}</td>
                    <td>{{ $p->lectura_at ? $p->lectura_at->format('d/m/Y') : 'Pendiente' }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <h2>Agenda</h2>
    @if ($acta->agenda)
        <div class="contenido">{!! $acta->agenda !!}</div>
    @else
        <p class="vacio">Sin agenda registrada.</p>
    @endif

    <h2>Desarrollo</h2>
    @if ($acta->desarrollo)
        <div class="contenido">{!! $acta->desarrollo !!}</div>
    @else
        <p class="vacio">Sin desarrollo registrado.</p>
    @endif

    <h2>Acuerdos</h2>
    @if ($acta->acuerdos->isEmpty())
        <p class="vacio">No se registraron acuerdos.</p>
    @else
        <table class="lista">
            <thead><tr><th style="width: 5%">N.º</th><th>Acuerdo</th><th style="width: 24%">Responsable</th><th style="width: 13%">Compromiso</th><th style="width: 11%">Estado</th></tr></thead>
            <tbody>
                @foreach ($acta->acuerdos as $i => $a)
                    <tr>
                        <td>{{ $i + 1 }}</td>
                        <td>{{ $a->descripcion }}</td>
                        <td>{{ $a->responsable_nombre ?: '—' }}</td>
                        <td>{{ $a->fecha_compromiso?->format('d/m/Y') ?? '—' }}</td>
                        <td>{{ $a->cumplido ? 'Cumplido' : 'Pendiente' }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    @endif

    @if (! empty($fotos))
        <h2>Fotos de la visita</h2>
        <table class="fotos">
            @foreach (array_chunk($fotos, 3) as $fila)
                <tr>
                    @foreach ($fila as $foto)
                        <td><img src="{{ $foto }}" alt=""></td>
                    @endforeach
                    @for ($i = count($fila); $i < 3; $i++)
                        <td></td>
                    @endfor
                </tr>
            @endforeach
        </table>
    @endif

    <table class="firmas">
        <tr>
            <td><div class="linea"></div>{{ $jefe ?? etiqueta('cargo.jefe_principal') }}<br><span class="sistema">{{ etiqueta('cargo.jefe_principal') }}</span></td>
            <td><div class="linea"></div>{{ $proyecto->entidad?->razon_social }}<br><span class="sistema">{{ etiqueta('termino.entidad') }}</span></td>
        </tr>
    </table>
</body>
</html>
