<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Constancia;
use App\Models\Proyecto;
use App\Services\AccesoProyectos;
use App\Services\Actividad;
use App\Services\Configuracion;
use App\Services\Constancias;
use App\Services\Notificador;
use App\Services\Personalizacion;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;

/**
 * Constancias de culminacion. Las emite y anula el administrador; el equipo
 * del proyecto las consulta y descarga. La verificacion publica esta en
 * PublicoController.
 */
class ConstanciaController extends Controller
{
    public function porProyecto(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        $gestiona = AccesoProyectos::veTodos($usuario) && $usuario->puede('proyectos', 'editar');
        $vigente = $proyecto->constancias()->whereNull('user_id')->where('estado', 'vigente')->exists();

        // Integrantes (tambien los que salieron) y si ya tienen su constancia vigente (F17).
        $conVigente = $proyecto->constancias()->whereNotNull('user_id')->where('estado', 'vigente')->pluck('codigo', 'user_id');
        $integrantes = $proyecto->estado === 'culminado' || $conVigente->isNotEmpty()
            ? Constancias::participantes($proyecto)->map(fn ($p) => [...$p, 'constancia' => $conVigente[$p['user_id']] ?? null])->values()
            : collect();

        return response()->json([
            'constancias' => $proyecto->constancias()->with(['emisor:id,nombres,apellidos', 'anulador:id,nombres,apellidos'])->orderByDesc('id')->get()
                ->map(fn (Constancia $c) => [
                    ...Constancias::publica($c),
                    'id' => $c->id,
                    'user_id' => $c->user_id,
                    'emitida_por' => $c->emisor?->nombre_completo,
                    'anulada_por' => $c->anulador?->nombre_completo,
                    'url_verificacion' => $c->urlVerificacion(),
                ]),
            'integrantes' => $integrantes,
            'nota_final' => Constancias::notaFinal($proyecto),
            'permisos' => [
                'emitir' => $gestiona && $proyecto->estado === 'culminado' && ! $vigente,
                'emitir_integrantes' => $gestiona && $proyecto->estado === 'culminado' && $integrantes->contains(fn ($i) => ! $i['constancia']),
                'anular' => $gestiona,
            ],
            'motivo_no_emitir' => $proyecto->estado !== 'culminado'
                ? 'La constancia se emite cuando el proyecto culmina (al aprobar su última fase).'
                : ($vigente ? 'Ya tiene una constancia vigente. Para emitir otra, anule la actual.' : null),
        ]);
    }

    public function emitir(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        $this->exigirGestion($request);
        if ($proyecto->estado !== 'culminado') {
            abort(422, 'Solo se emite constancia a un proyecto culminado (con todas sus fases aprobadas).');
        }
        if ($proyecto->constancias()->whereNull('user_id')->where('estado', 'vigente')->exists()) {
            abort(422, 'El proyecto ya tiene una constancia vigente. Anúlela si necesita emitir otra.');
        }

        $constancia = Constancias::emitir($proyecto, $usuario);
        Notificador::enviar(Notificador::equipo($proyecto), 'proyecto_estado', 'Se emitió la constancia '.$constancia->codigo.' de '.$proyecto->codigo,
            'Puede descargarla desde el proyecto.', '/proyectos/'.$proyecto->id.'?pestana=constancia', $proyecto);

        return response()->json(['message' => "Constancia {$constancia->codigo} emitida.", 'constancia' => ['id' => $constancia->id, 'codigo' => $constancia->codigo]], 201);
    }

    /** Constancias de los integrantes que aun no tienen una vigente (o solo de los indicados en user_ids). */
    public function emitirIntegrantes(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        $this->exigirGestion($request);
        if ($proyecto->estado !== 'culminado') {
            abort(422, 'Solo se emiten constancias a los integrantes de un proyecto culminado.');
        }
        $datos = $request->validate(['user_ids' => ['nullable', 'array'], 'user_ids.*' => ['integer']]);

        $emitidas = Constancias::emitirIntegrantes($proyecto, $usuario, $datos['user_ids'] ?? null);
        if ($emitidas->isEmpty()) {
            abort(422, 'Todos los integrantes elegidos ya tienen su constancia vigente.');
        }
        foreach ($emitidas as $constancia) {
            Notificador::enviar($constancia->user_id, 'proyecto_estado', 'Se emitió su constancia '.$constancia->codigo.' de '.$proyecto->codigo,
                'Puede descargarla desde Mi perfil.', '/mi-perfil', $proyecto);
        }
        Actividad::registrar('proyectos', 'emitir', 'Emitió '.$emitidas->count().' constancia(s) de integrantes de '.$proyecto->codigo.': '
            .$emitidas->pluck('codigo')->implode(', '), $proyecto);

        return response()->json(['message' => $emitidas->count() === 1
            ? 'Se emitió la constancia '.$emitidas->first()->codigo.'.'
            : 'Se emitieron '.$emitidas->count().' constancias de integrantes.'], 201);
    }

    /** Constancias propias de quien consulta (Mi perfil), aunque ya no este en el equipo. */
    public function mias(Request $request): JsonResponse
    {
        $constancias = Constancia::with('proyecto:id,codigo,titulo')->where('user_id', $request->user()->id)->orderByDesc('id')->get()
            ->map(fn (Constancia $c) => [
                'id' => $c->id,
                'codigo' => $c->codigo,
                'estado' => $c->estado,
                'emitida_at' => $c->emitida_at?->format('Y-m-d'),
                'proyecto_codigo' => $c->datos['proyecto_codigo'] ?? $c->proyecto?->codigo,
                'proyecto_titulo' => $c->datos['titulo'] ?? $c->proyecto?->titulo,
                'cargo' => $c->datos['integrante']['cargo'] ?? null,
                'url_verificacion' => $c->urlVerificacion(),
            ]);

        return response()->json($constancias);
    }

    public function anular(Request $request, Constancia $constancia): JsonResponse
    {
        $this->exigirGestion($request);
        if ($constancia->estado === 'anulada') {
            abort(422, 'La constancia ya está anulada.');
        }
        $datos = $request->validate(['motivo' => ['required', 'string', 'min:10', 'max:500']],
            ['motivo.required' => 'Indique el motivo de la anulación.', 'motivo.min' => 'Explique el motivo con al menos 10 caracteres.'], ['motivo' => 'motivo']);

        $constancia->update(['estado' => 'anulada', 'anulada_at' => now(), 'anulada_por' => $request->user()->id, 'motivo_anulacion' => $datos['motivo']]);
        Actividad::registrar('proyectos', 'anular', 'Anuló la constancia '.$constancia->descripcionActividad().'. Motivo: '.$datos['motivo'], $constancia);

        return response()->json(['message' => "Constancia {$constancia->codigo} anulada. En el portal figurará como anulada."]);
    }

    /** PDF: "Constancia CST-2026-0001 - PIA-2026-0001.pdf". */
    public function pdf(Request $request, Constancia $constancia): Response
    {
        // La propia constancia se descarga aunque la persona ya no este en el equipo.
        if ($constancia->user_id !== $request->user()->id) {
            AccesoProyectos::verificar($constancia->proyecto, $request->user());
        }

        $logo = null;
        $ruta = Configuracion::valor('institucion.logo');
        if ($ruta && Storage::disk('local')->exists($ruta)) {
            $logo = 'data:'.(Storage::disk('local')->mimeType($ruta) ?: 'image/png').';base64,'.base64_encode(Storage::disk('local')->get($ruta));
        }
        $color = (string) Configuracion::valor('apariencia.color_primario', '#1d4f91');

        $pdf = Pdf::loadView('pdf.constancia', [
            'c' => $constancia,
            'd' => $constancia->datos,
            'qr' => Constancias::qr($constancia),
            'logo' => $logo,
            'sigla' => Configuracion::valor('institucion.sigla'),
            'color' => preg_match('/^#[0-9a-f]{6}$/i', $color) ? $color : '#1d4f91',
            'pie' => Configuracion::valor('institucion.pie_pdf'),
            'marca' => Personalizacion::marcaPdf(),
            // Firma escaneada que tenia la configuracion al emitir la constancia.
            'firma' => Personalizacion::dataUri($constancia->datos['firma_imagen'] ?? null),
        ])->setPaper('a4', 'landscape')->setOption('isFontSubsettingEnabled', true);

        Actividad::registrar('proyectos', 'pdf', 'Descargó la constancia '.$constancia->descripcionActividad(), $constancia);

        $persona = $constancia->datos['integrante']['nombre'] ?? null;

        return $pdf->download('Constancia '.$constancia->codigo.' - '.($constancia->datos['proyecto_codigo'] ?? '').($persona ? ' - '.$persona : '').'.pdf');
    }

    private function exigirGestion(Request $request): void
    {
        $usuario = $request->user();
        if (! AccesoProyectos::veTodos($usuario) || ! $usuario->puede('proyectos', 'editar')) {
            abort(403, 'Solo el administrador puede emitir o anular constancias.');
        }
    }
}
