<?php

namespace App\Http\Controllers\API;

use App\Exports\ReporteExport;
use App\Http\Controllers\Controller;
use App\Models\Catalogo;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Actividad;
use App\Services\Configuracion;
use App\Services\Personalizacion;
use App\Services\Reportes;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Maatwebsite\Excel\Facades\Excel;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Reportes predefinidos en pantalla, Excel y PDF. */
class ReporteController extends Controller
{
    public function opciones(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $veTodos = AccesoProyectos::veTodos($usuario);
        $personas = fn (string $slug) => User::visiblesPara($usuario)->whereHas('roles', fn ($r) => $r->where('slug', $slug))->orderBy('apellidos')->get(['id', 'nombres', 'apellidos'])
            ->map(fn ($u) => ['id' => $u->id, 'nombre' => $u->nombre_completo])->values();

        return response()->json([
            'tipos' => collect(Reportes::TIPOS)->keys()->map(fn ($t) => ['valor' => $t, 'nombre' => Reportes::nombre($t)])->values(),
            'categorias' => Catalogo::where('codigo', 'categorias_proyecto')->first()?->items()->orderBy('nombre')->get(['id', 'nombre']) ?? [],
            'jefes' => $veTodos ? $personas('jefe') : [],
            'consultores' => $personas('consultor'),
            'alcance' => $veTodos ? 'Todos los proyectos' : 'Solo los proyectos a su cargo',
        ]);
    }

    public function ver(Request $request, string $tipo): JsonResponse
    {
        [$filtros, $reporte] = $this->generar($request, $tipo);

        return response()->json([...$reporte, 'filtros_texto' => Reportes::describirFiltros($filtros)]);
    }

    /** Excel: "Reporte general de proyectos - 21-10-2026.xlsx". */
    public function excel(Request $request, string $tipo): BinaryFileResponse
    {
        [$filtros, $reporte] = $this->generar($request, $tipo);
        $color = ltrim((string) Configuracion::valor('apariencia.color_primario', '#1d4f91'), '#');
        Actividad::registrar('reportes', 'exportar', 'Exportó a Excel "'.$reporte['titulo'].'" ('.$reporte['total'].' filas)');

        return Excel::download(
            new ReporteExport($reporte, Reportes::describirFiltros($filtros), now()->format('d/m/Y H:i'), preg_match('/^[0-9a-f]{6}$/i', $color) ? strtoupper($color) : '1D4F91'),
            $reporte['titulo'].' - '.now()->format('d-m-Y').'.xlsx'
        );
    }

    public function pdf(Request $request, string $tipo): Response
    {
        [$filtros, $reporte] = $this->generar($request, $tipo);
        $color = (string) Configuracion::valor('apariencia.color_primario', '#1d4f91');
        Actividad::registrar('reportes', 'exportar', 'Exportó a PDF "'.$reporte['titulo'].'" ('.$reporte['total'].' filas)');

        return Pdf::loadView('pdf.reporte', [
            'reporte' => $reporte,
            'filtros' => Reportes::describirFiltros($filtros),
            'institucion' => Configuracion::valor('institucion.nombre'),
            'sistema' => Configuracion::valor('institucion.nombre_sistema'),
            'pie' => Configuracion::valor('institucion.pie_pdf'),
            'color' => preg_match('/^#[0-9a-f]{6}$/i', $color) ? $color : '#1d4f91',
            'generado' => now()->format('d/m/Y H:i'),
            'marca' => Personalizacion::marcaPdf(),
        ])->setPaper('a4', 'landscape')->setOption('isFontSubsettingEnabled', true)
            ->download($reporte['titulo'].' - '.now()->format('d-m-Y').'.pdf');
    }

    /** @return array{0: array, 1: array} */
    private function generar(Request $request, string $tipo): array
    {
        if (! array_key_exists($tipo, Reportes::TIPOS)) {
            abort(404, 'El reporte solicitado no existe.');
        }
        $filtros = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'estado' => ['nullable', Rule::in(['borrador', 'en_ejecucion', 'suspendido', 'culminado', 'archivado'])],
            'categoria_id' => ['nullable', 'integer'],
            'jefe_id' => ['nullable', 'integer'],
            'consultor_id' => ['nullable', 'integer'],
            'desde' => ['nullable', 'date'],
            'hasta' => ['nullable', 'date', ...($request->filled('desde') ? ['after_or_equal:desde'] : [])],
            'columnas' => ['nullable', 'array'],
            'columnas.*' => ['string', 'max:40'],
        ], ['hasta.after_or_equal' => 'La fecha "hasta" no puede ser anterior a "desde".']);

        // El jefe no filtra por otros jefes: su alcance ya son sus proyectos.
        if (! AccesoProyectos::veTodos($request->user())) {
            unset($filtros['jefe_id']);
        }

        return [$filtros, Reportes::generar($tipo, $filtros, $request->user())];
    }
}
