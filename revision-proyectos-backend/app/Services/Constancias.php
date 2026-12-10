<?php

namespace App\Services;

use App\Models\Constancia;
use App\Models\Proyecto;
use App\Models\ProyectoIntegrante;
use App\Models\User;
use chillerlan\QRCode\Common\EccLevel;
use chillerlan\QRCode\Output\QRGdImagePNG;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use Illuminate\Support\Facades\DB;

/**
 * Emision de constancias de culminacion: codigo CST-AAAA-0000 (se reinicia
 * cada anio), copia fija de los datos impresos y codigo QR de verificacion.
 * La del proyecto tiene user_id null; las de cada integrante (F17) llevan su
 * user_id, cargo y periodo de participacion (incluye a quienes salieron, H6).
 */
class Constancias
{
    /** Nota final del proyecto: notas de fase (ultimo ciclo aprobado no reabierto) ponderadas por peso. */
    public static function notaFinal(Proyecto $proyecto): ?float
    {
        $proyecto->loadMissing('fases.ciclos');
        $suma = 0.0;
        $pesos = 0.0;
        foreach ($proyecto->fases as $fase) {
            $ciclo = $fase->estado === 'aprobada' ? $fase->ciclos->whereNull('reabierto_at')->sortByDesc('ciclo')->first() : null;
            if ($ciclo?->nota !== null) {
                $suma += $fase->peso * $ciclo->nota;
                $pesos += $fase->peso;
            }
        }

        return $pesos > 0 ? round($suma / $pesos, 2) : null;
    }

    public static function emitir(Proyecto $proyecto, User $usuario): Constancia
    {
        $proyecto->load(['entidad', 'integrantes.usuario', 'rubrica']);
        $nombres = fn (string $tipo) => $proyecto->integrantes->where('tipo', $tipo)
            ->sortBy(fn ($i) => str_ends_with($i->cargo, 'principal') ? 0 : 1)
            ->map(fn ($i) => ['nombre' => $i->usuario?->nombre_completo, 'cargo' => ProyectoIntegrante::nombreCargo($i->cargo)])->values()->all();

        return DB::transaction(function () use ($proyecto, $usuario, $nombres) {
            // Bloquea el proyecto: dos emisiones simultaneas no crean dos constancias vigentes.
            $bloqueado = Proyecto::whereKey($proyecto->id)->lockForUpdate()->first();
            if (! $bloqueado || $bloqueado->estado !== 'culminado') {
                abort(422, 'Solo se emite constancia a un proyecto culminado (con todas sus fases aprobadas).');
            }
            if (Constancia::where('proyecto_id', $proyecto->id)->whereNull('user_id')->where('estado', 'vigente')->exists()) {
                abort(422, 'El proyecto ya tiene una constancia vigente. Anúlela si necesita emitir otra.');
            }
            $codigo = Correlativos::siguiente('constancia', Configuracion::valor('constancias.prefijo_codigo', 'CST'));

            return Constancia::create([
                'proyecto_id' => $proyecto->id,
                'codigo' => $codigo,
                'nota_final' => self::notaFinal($proyecto),
                'estado' => 'vigente',
                'emitida_at' => now(),
                'emitida_por' => $usuario->id,
                'datos' => self::datosProyecto($proyecto, $nombres),
            ]);
        });
    }

    /**
     * Participacion de cada persona en el proyecto (tambien quienes salieron): cargo de su
     * ultima participacion, desde la primera fecha de ingreso hasta la ultima salida.
     * @return \Illuminate\Support\Collection<int, array{user_id: int, nombre: string, cargo: string, desde: ?string, hasta: ?string}>
     */
    public static function participantes(Proyecto $proyecto)
    {
        // Quien entro al registrarse el proyecto participa desde el inicio del proyecto
        // (el proyecto pudo registrarse en el sistema despues de empezar).
        $registro = $proyecto->created_at?->format('Y-m-d');
        $inicio = $proyecto->fecha_inicio?->format('Y-m-d');

        return ProyectoIntegrante::withTrashed()->with('usuario')->where('proyecto_id', $proyecto->id)->orderBy('id')->get()
            ->groupBy('user_id')
            ->map(function ($filas, $userId) use ($registro, $inicio) {
                $ultima = $filas->sortByDesc('id')->first();
                $vigente = $filas->contains(fn ($f) => ! $f->trashed());
                $desde = $filas->min(fn ($f) => $f->desde?->format('Y-m-d'));

                return [
                    'user_id' => (int) $userId,
                    'nombre' => $ultima->usuario?->nombre_completo,
                    'cargo' => ProyectoIntegrante::nombreCargo($ultima->cargo),
                    'desde' => $inicio && (! $desde || $desde <= $registro) ? $inicio : $desde,
                    'hasta' => $vigente ? null : $filas->max(fn ($f) => $f->hasta?->format('Y-m-d')),
                ];
            })->values();
    }

    /**
     * Emite la constancia de cada integrante que aun no tiene una vigente.
     * @param  array<int>|null  $soloUsuarios  null = a todos
     * @return \Illuminate\Support\Collection<int, Constancia>
     */
    public static function emitirIntegrantes(Proyecto $proyecto, User $usuario, ?array $soloUsuarios = null)
    {
        $proyecto->load(['entidad', 'integrantes.usuario', 'rubrica']);
        $nombres = fn (string $tipo) => $proyecto->integrantes->where('tipo', $tipo)
            ->sortBy(fn ($i) => str_ends_with($i->cargo, 'principal') ? 0 : 1)
            ->map(fn ($i) => ['nombre' => $i->usuario?->nombre_completo, 'cargo' => ProyectoIntegrante::nombreCargo($i->cargo)])->values()->all();

        return DB::transaction(function () use ($proyecto, $usuario, $soloUsuarios, $nombres) {
            $bloqueado = Proyecto::whereKey($proyecto->id)->lockForUpdate()->first();
            if (! $bloqueado || $bloqueado->estado !== 'culminado') {
                abort(422, 'Solo se emiten constancias a los integrantes de un proyecto culminado.');
            }
            $conVigente = Constancia::where('proyecto_id', $proyecto->id)->whereNotNull('user_id')->where('estado', 'vigente')->pluck('user_id')->all();
            $base = self::datosProyecto($proyecto, $nombres);
            $nota = self::notaFinal($proyecto);

            return self::participantes($proyecto)
                ->filter(fn ($p) => ! in_array($p['user_id'], $conVigente, true) && ($soloUsuarios === null || in_array($p['user_id'], $soloUsuarios, true)))
                ->map(fn ($p) => Constancia::create([
                    'proyecto_id' => $proyecto->id,
                    'user_id' => $p['user_id'],
                    'codigo' => Correlativos::siguiente('constancia', Configuracion::valor('constancias.prefijo_codigo', 'CST')),
                    'nota_final' => $nota,
                    'estado' => 'vigente',
                    'emitida_at' => now(),
                    'emitida_por' => $usuario->id,
                    'datos' => [...$base, 'integrante' => collect($p)->except('user_id')->all()],
                ]))->values();
        });
    }

    /** Copia fija de los datos impresos en la constancia. */
    private static function datosProyecto(Proyecto $proyecto, \Closure $nombres): array
    {
        return [
            'proyecto_codigo' => $proyecto->codigo,
            'titulo' => $proyecto->titulo,
            'entidad' => $proyecto->entidad?->razon_social,
            'fecha_inicio' => $proyecto->fecha_inicio?->format('Y-m-d'),
            'fecha_fin' => $proyecto->fecha_fin?->format('Y-m-d'),
            'escala_max' => $proyecto->rubrica?->escala_max,
            'jefes' => $nombres('jefe'),
            'consultores' => $nombres('consultor'),
            'titulo_constancia' => Configuracion::valor('constancias.titulo', 'Constancia de culminación de proyecto de investigación aplicada'),
            'firmante_nombre' => Configuracion::valor('constancias.firmante_nombre'),
            'firmante_cargo' => Configuracion::valor('constancias.firmante_cargo'),
            // Ruta de la firma escaneada vigente al emitir (el archivo nunca se borra).
            'firma_imagen' => Configuracion::valor('constancias.firma_imagen'),
            'institucion' => Configuracion::valor('institucion.nombre'),
        ];
    }

    /** QR en PNG (data URI) con la direccion de verificacion. */
    public static function qr(Constancia $constancia): string
    {
        $opciones = new QROptions([
            'outputInterface' => QRGdImagePNG::class,
            'outputBase64' => true,
            'eccLevel' => EccLevel::M,
            'scale' => 6,
            'addQuietzone' => true,
        ]);

        return (new QRCode($opciones))->render($constancia->urlVerificacion());
    }

    /** Datos publicos de verificacion (sin correos ni documentos de identidad). */
    public static function publica(Constancia $c): array
    {
        $d = $c->datos;

        return [
            'codigo' => $c->codigo,
            'estado' => $c->estado,
            'emitida_at' => $c->emitida_at?->format('Y-m-d'),
            'anulada_at' => $c->anulada_at?->format('Y-m-d'),
            'motivo_anulacion' => $c->estado === 'anulada' ? $c->motivo_anulacion : null,
            'titulo_constancia' => $d['titulo_constancia'] ?? null,
            'proyecto_codigo' => $d['proyecto_codigo'] ?? null,
            'titulo' => $d['titulo'] ?? null,
            'entidad' => $d['entidad'] ?? null,
            'fecha_inicio' => $d['fecha_inicio'] ?? null,
            'fecha_fin' => $d['fecha_fin'] ?? null,
            'nota_final' => $c->nota_final,
            'escala_max' => $d['escala_max'] ?? null,
            'jefes' => $d['jefes'] ?? [],
            'consultores' => $d['consultores'] ?? [],
            'institucion' => $d['institucion'] ?? null,
            // Constancia de un integrante: nombre, cargo y periodo de participacion.
            'integrante' => $d['integrante'] ?? null,
        ];
    }
}
