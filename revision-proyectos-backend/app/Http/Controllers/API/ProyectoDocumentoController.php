<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Archivo;
use App\Models\ArchivoDescarga;
use App\Models\Catalogo;
use App\Models\Proyecto;
use App\Models\ProyectoDocumento;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Archivos;
use App\Services\DocumentosObligatorios;
use App\Services\FlujoEntregables;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Documentos generales del proyecto (convenio, TDR, plan de trabajo...) y los
 * obligatorios para pasar a "En ejecucion". Cada documento tiene versiones
 * (todas se conservan), un nivel de acceso y el registro de sus descargas.
 *
 *  - Interno y publico: los ve todo el equipo del proyecto y los administradores.
 *  - Confidencial: solo los administradores y el jefe principal.
 */
class ProyectoDocumentoController extends Controller
{
    private const EXTENSIONES = 'pdf,doc,docx,xls,xlsx,ppt,pptx,zip,jpg,jpeg,png';

    public function index(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        $confidencial = $this->veConfidencial($proyecto, $usuario);

        $documentos = $proyecto->documentos()->with('tipo:id,nombre')
            ->when(! $confidencial, fn ($q) => $q->where('nivel', '!=', 'confidencial'))
            ->when(AccesoProyectos::esContraparte($usuario), fn ($q) => $q->where('nivel', '!=', 'interno'))
            ->orderByRaw('CASE WHEN obligatorio_tipo IS NULL THEN 1 ELSE 0 END')->orderBy('nombre')->get()
            ->map(fn (ProyectoDocumento $d) => $this->formato($d));

        return response()->json([
            'documentos' => $documentos,
            'obligatorios' => [
                'exigidos' => DocumentosObligatorios::exigidos(),
                // Un obligatorio confidencial que no se puede ver igual cuenta como subido.
                'lista' => DocumentosObligatorios::estado($proyecto),
            ],
            'permisos' => [
                'gestionar' => $this->puedeGestionar($proyecto, $usuario),
                'ver_descargas' => AccesoProyectos::veTodos($usuario),
                'ver_confidencial' => $confidencial,
            ],
        ]);
    }

    public function store(Request $request, Proyecto $proyecto): JsonResponse
    {
        $this->verificarGestion($proyecto, $request->user());
        $tipos = Catalogo::where('codigo', 'tipos_documento')->value('id');
        $aplicables = DocumentosObligatorios::aplicables((bool) $proyecto->involucra_personas);

        // El nombre de un obligatorio se completa solo si no se indico.
        if ($request->filled('obligatorio_tipo') && ! $request->filled('nombre')) {
            $request->merge(['nombre' => ProyectoDocumento::OBLIGATORIOS[$request->input('obligatorio_tipo')] ?? null]);
        }

        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:200'],
            'tipo_documento_id' => ['nullable', 'integer', Rule::exists('catalogo_items', 'id')->where('catalogo_id', $tipos)->whereNull('deleted_at')],
            'obligatorio_tipo' => ['nullable', Rule::in($aplicables)],
            'nivel' => ['nullable', Rule::in(array_keys(ProyectoDocumento::NIVELES))],
            'descripcion' => ['nullable', 'string', 'max:500'],
            ...$this->reglasArchivo(),
        ], [
            ...$this->mensajesArchivo(),
            'obligatorio_tipo.in' => 'Ese documento obligatorio no aplica a este proyecto.',
        ], ['nombre' => 'nombre del documento', 'nivel' => 'nivel de acceso']);

        if (! empty($datos['obligatorio_tipo']) && $proyecto->documentos()->where('obligatorio_tipo', $datos['obligatorio_tipo'])->exists()) {
            abort(422, 'Ya se subió "'.ProyectoDocumento::OBLIGATORIOS[$datos['obligatorio_tipo']].'". Para cambiarlo, suba una nueva versión de ese documento.');
        }
        $datos['nivel'] ??= 'interno';

        $documento = DB::transaction(function () use ($proyecto, $datos, $request) {
            $documento = $proyecto->documentos()->create(collect($datos)->only(['nombre', 'tipo_documento_id', 'obligatorio_tipo', 'nivel', 'descripcion'])->all());
            Archivos::guardar($request->file('archivo'), $documento, 'documento', "proyectos/{$proyecto->id}/documentos/{$documento->id}");

            return $documento;
        });

        return response()->json(['message' => 'Documento subido.', 'documento' => $this->formato($documento->load('tipo'))], 201);
    }

    /** Cambia nombre, tipo, descripcion o nivel de acceso (el archivo cambia con una nueva version). */
    public function update(Request $request, Proyecto $proyecto, ProyectoDocumento $documento): JsonResponse
    {
        $this->verificarDocumento($proyecto, $documento, $request->user());
        $this->verificarGestion($proyecto, $request->user());
        $tipos = Catalogo::where('codigo', 'tipos_documento')->value('id');

        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:200'],
            'tipo_documento_id' => ['nullable', 'integer', Rule::exists('catalogo_items', 'id')->where('catalogo_id', $tipos)->whereNull('deleted_at')],
            'nivel' => ['required', Rule::in(array_keys(ProyectoDocumento::NIVELES))],
            'descripcion' => ['nullable', 'string', 'max:500'],
        ], [], ['nombre' => 'nombre del documento', 'nivel' => 'nivel de acceso']);

        $documento->update($datos);

        return response()->json(['message' => 'Documento actualizado.', 'documento' => $this->formato($documento->load('tipo'))]);
    }

    public function nuevaVersion(Request $request, Proyecto $proyecto, ProyectoDocumento $documento): JsonResponse
    {
        $this->verificarDocumento($proyecto, $documento, $request->user());
        $this->verificarGestion($proyecto, $request->user());
        $request->validate($this->reglasArchivo(), $this->mensajesArchivo());

        $archivo = Archivos::guardar($request->file('archivo'), $documento, 'documento', "proyectos/{$proyecto->id}/documentos/{$documento->id}");

        return response()->json(['message' => "Nueva versión guardada (v{$archivo->version}).", 'documento' => $this->formato($documento->load('tipo'))]);
    }

    public function versiones(Request $request, Proyecto $proyecto, ProyectoDocumento $documento): JsonResponse
    {
        $this->verificarDocumento($proyecto, $documento, $request->user());
        $verDescargas = AccesoProyectos::veTodos($request->user());

        return response()->json($this->archivos($documento)->map(fn (Archivo $a) => [
            ...$a->resumen(),
            'descargas' => $verDescargas ? $a->descargas_count : null,
        ])->values());
    }

    /** Quien descargo cada version (solo administradores). */
    public function descargas(Request $request, Proyecto $proyecto, ProyectoDocumento $documento): JsonResponse
    {
        $this->verificarDocumento($proyecto, $documento, $request->user());
        AccesoProyectos::exigirAdministracion($request->user());

        $registros = ArchivoDescarga::with(['usuario:id,nombres,apellidos', 'archivo' => fn ($q) => $q->select('id', 'version')])
            ->whereIn('archivo_id', $this->archivos($documento)->pluck('id'))
            ->orderByDesc('created_at')->orderByDesc('id')->limit(300)->get()
            ->map(fn (ArchivoDescarga $d) => [
                'id' => $d->id,
                'version' => $d->archivo?->version,
                'usuario' => $d->usuario?->nombre_completo ?? 'Desconocido',
                'ip' => $d->ip,
                'fecha' => $d->created_at?->format('Y-m-d H:i:s'),
            ]);

        return response()->json($registros);
    }

    /** Descarga la version vigente o la indicada (?version=2). */
    public function descargar(Request $request, Proyecto $proyecto, ProyectoDocumento $documento): BinaryFileResponse
    {
        $this->verificarDocumento($proyecto, $documento, $request->user());

        $archivo = $request->filled('version')
            ? $this->archivos($documento)->firstWhere('version', $request->integer('version'))
            : $this->archivos($documento)->first();
        if (! $archivo) {
            abort(404, 'La versión solicitada no existe o está en la Papelera.');
        }

        // Nombre util: "Convenio - PIA-2026-0001 - v2"
        $nombre = $documento->nombre.' - '.$proyecto->codigo.' - v'.$archivo->version;

        return Archivos::descargar($archivo, $nombre);
    }

    public function destroy(Request $request, Proyecto $proyecto, ProyectoDocumento $documento): JsonResponse
    {
        $this->verificarDocumento($proyecto, $documento, $request->user());
        $this->verificarGestion($proyecto, $request->user());
        if ($documento->obligatorio_tipo && $proyecto->estado !== 'borrador' && DocumentosObligatorios::exigidos()) {
            abort(422, 'Es un documento obligatorio de un proyecto que ya está en ejecución: suba una nueva versión en lugar de enviarlo a la Papelera.');
        }

        $documento->delete();

        return response()->json(['message' => 'El documento se envió a la Papelera con todas sus versiones.']);
    }

    private function archivos(ProyectoDocumento $documento)
    {
        return Archivo::with('autor:id,nombres,apellidos')->withCount('descargas')
            ->where('archivable_type', ProyectoDocumento::class)
            ->where('archivable_id', $documento->id)
            ->orderByDesc('version')
            ->get();
    }

    /** El documento es del proyecto, el usuario ve el proyecto y, si es confidencial, puede verlo. */
    private function verificarDocumento(Proyecto $proyecto, ProyectoDocumento $documento, User $usuario): void
    {
        if ($documento->proyecto_id !== $proyecto->id) {
            abort(404, 'El documento no pertenece a este proyecto.');
        }
        AccesoProyectos::verificar($proyecto, $usuario);
        if ($documento->nivel === 'interno' && AccesoProyectos::esContraparte($usuario)) {
            abort(403, 'Este documento es interno del equipo del proyecto.');
        }
        if ($documento->nivel === 'confidencial' && ! $this->veConfidencial($proyecto, $usuario)) {
            abort(403, 'Este documento es confidencial: solo lo ven los administradores y el '.mb_strtolower(etiqueta('cargo.jefe_principal')).'.');
        }
    }

    private function veConfidencial(Proyecto $proyecto, User $usuario): bool
    {
        // La contraparte firma los acuerdos confidenciales con la institucion: tambien los ve.
        return AccesoProyectos::veTodos($usuario) || FlujoEntregables::esJefePrincipal($proyecto, $usuario)
            || AccesoProyectos::esContraparte($usuario);
    }

    private function esAdministrador(User $usuario): bool
    {
        return $usuario->puede('proyectos', 'editar') && AccesoProyectos::veTodos($usuario);
    }

    /**
     * Suben documentos el administrador o un jefe del proyecto. En un proyecto
     * culminado o archivado solo el administrador (decision D5).
     */
    private function puedeGestionar(Proyecto $proyecto, User $usuario): bool
    {
        if ($this->esAdministrador($usuario)) {
            return true;
        }

        return ! in_array($proyecto->estado, ['culminado', 'archivado'], true)
            && $proyecto->integrantes()->where('user_id', $usuario->id)->where('tipo', 'jefe')->exists();
    }

    private function verificarGestion(Proyecto $proyecto, User $usuario): void
    {
        AccesoProyectos::verificar($proyecto, $usuario);
        if ($this->puedeGestionar($proyecto, $usuario)) {
            return;
        }
        if (in_array($proyecto->estado, ['culminado', 'archivado'], true)) {
            abort(403, 'El proyecto está "'.Proyecto::ESTADOS[$proyecto->estado].'": solo un administrador puede subir o cambiar sus documentos.');
        }
        abort(403, 'Solo el administrador o un '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto puede gestionar sus documentos.');
    }

    private function reglasArchivo(): array
    {
        return ['archivo' => ['bail', 'required', 'file', 'mimes:'.self::EXTENSIONES, 'max:25600']];
    }

    private function mensajesArchivo(): array
    {
        return [
            'archivo.required' => 'Seleccione el archivo. Si lo eligió, puede que supere el tamaño que acepta el servidor ('.Archivos::limiteServidor().').',
            'archivo.uploaded' => 'El servidor rechazó el archivo: supera el tamaño máximo que acepta ('.Archivos::limiteServidor().').',
            'archivo.mimes' => 'Tipo de archivo no permitido. Use PDF, Word, Excel, PowerPoint, ZIP o imagen (JPG, PNG).',
            'archivo.max' => 'El archivo no debe pesar más de 25 MB.',
        ];
    }

    private function formato(ProyectoDocumento $d): array
    {
        $archivos = $this->archivos($d);

        return [
            'id' => $d->id,
            'nombre' => $d->nombre,
            'descripcion' => $d->descripcion,
            'tipo_documento_id' => $d->tipo_documento_id,
            'tipo' => $d->tipo?->nombre,
            'obligatorio_tipo' => $d->obligatorio_tipo,
            'obligatorio' => $d->obligatorio_tipo ? ProyectoDocumento::OBLIGATORIOS[$d->obligatorio_tipo] ?? null : null,
            'nivel' => $d->nivel,
            'nivel_nombre' => ProyectoDocumento::NIVELES[$d->nivel] ?? $d->nivel,
            'versiones' => $archivos->count(),
            'vigente' => $archivos->first()?->resumen(),
        ];
    }
}
