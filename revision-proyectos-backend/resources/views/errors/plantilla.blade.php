<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('titulo') | {{ config('app.name') }}</title>
    <style>
        * { box-sizing: border-box; }
        body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px;
               background: #f8fafc; color: #334155; font: 13px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
        .tarjeta { width: 100%; max-width: 440px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; }
        .codigo { display: inline-block; font-size: 12px; font-weight: 600; color: #1d4f91; background: #eef3fa;
                  border-radius: 999px; padding: 2px 10px; margin-bottom: 12px; }
        h1 { font-size: 18px; margin: 0 0 6px; color: #0f172a; }
        p { margin: 0 0 18px; color: #64748b; }
        a { display: inline-block; background: #1d4f91; color: #fff; text-decoration: none; padding: 8px 14px; border-radius: 8px; font-size: 12px; }
        @media (prefers-color-scheme: dark) {
            body { background: #0f172a; color: #cbd5e1; }
            .tarjeta { background: #1e293b; border-color: #334155; }
            h1 { color: #f1f5f9; } p { color: #94a3b8; }
            .codigo { background: #1e3a5f; color: #93c5fd; }
        }
    </style>
</head>
<body>
    <div class="tarjeta">
        <span class="codigo">Error @yield('codigo')</span>
        <h1>@yield('titulo')</h1>
        <p>@yield('mensaje')</p>
        <a href="{{ config('app.frontend_url') }}">Volver al sistema</a>
    </div>
</body>
</html>
