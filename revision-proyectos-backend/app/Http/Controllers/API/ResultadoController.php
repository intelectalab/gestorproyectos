<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Archivo;
use App\Models\Catalogo;
use App\Models\Proyecto;
use App\Models\Resultado;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Archivos;
use App\Services\FlujoEntregables;
use App\Services\ModulosOpcionales;
use App\Services\RolProyecto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Resultados del proyecto (F13): productos como articulos, prototipos o software,
 * con sus evidencias. Los registra el equipo (y el administrador); solo el
 * administrador y el jefe principal deciden si un resultado es publico. En el
 * portal se ve si ademas el proyecto esta publicado con "Resultados" visible.
 * Las evidencias nunca son publicas (decision H5).
 */
class ResultadoController extends Controller
{
    private const EXTENSIONES = 'pdf,doc,docx,xls,xlsx,ppt,pptx,zip,jpg,jpeg,png,csv,txt';

    public function index(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);

        $resultados = $proyecto->resultados()->with(['tipo:id,nombre', 'fase:id,orden,nombre', 'autor:id,nombres,apellidos', 'evidencias.autor:id,nombres,apellidos'])
            ->orderByDesc('fecha')->orderByDesc('id')->get();

        return response()->json([
            'resultados' => $resultados->map(fn (Resultado $r) => $this->formato($r, $proyecto, $usuario))->values(),
            'tipos' => $this->tipos(),
            'fases' => $proyecto->fases()->orderBy('orden')->get(['id', 'orden', 'nombre'])->map(fn ($f) => ['id' => $f->id, 'nombre' => $f->orden.'. '.$f->nombre])->values(),
            'portal' => [
                'publicado' => (bool) $proyecto->publicado,
                'muestra_resultados' => in_array('resultados', $proyecto->visibilidad_publica ?? [], true),
            ],
            'permisos' => [
                'registrar' => $this->puedeRegistrar($proyecto, $usuario),
                'publicar' => $this->puedePublicar($proyecto, $usuario),
            ],
        ]);
    }

    public function store(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        $this->exigirRegistro($proyecto, $usuario);
        $datos = $this->validar($request, $proyecto);
        $datos['es_publico'] = $this->puedePublicar($proyecto, $usuario) && ($datos['es_publico'] ?? false);
        $datos['requiere_conformidad'] = ModulosOpcionales::activo('contraparte') && ($datos['requiere_conformidad'] ?? false);

        $resultado = DB::transaction(function () use ($proyecto, $datos, $request) {
            $resultado = $proyecto->resultados()->create($datos);
            foreach ($request->file('evidencias', []) as $archivo) {
                Archivos::guardar($archivo, $resultado, 'resultado', "proyectos/{$proyecto->id}/resultados/{$resultado->id}", 1);
            }

            return $resultado;
        });

        return response()->json(['message' => 'Resultado "'.$resultado->titulo.'" registrado.'], 201);
    }

    public function update(Request $request, Resultado $resultado): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $resultado->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        $this->exigirEdicion($resultado, $usuario);
        $datos = $this->validar($request, $proyecto, false);
        // Solo quien puede publicar cambia la visibilidad; los demas la conservan.
        $datos['es_publico'] = $this->puedePublicar($proyecto, $usuario) ? (bool) ($datos['es_publico'] ?? false) : $resultado->es_publico;
        $datos['requiere_conformidad'] = ModulosOpcionales::activo('contraparte') ? (bool) ($datos['requiere_conformidad'] ?? false) : $resultado->requiere_conformidad;
        $resultado->update($datos);

        return response()->json(['message' => 'Resultado actualizado.']);
    }

    public function destroy(Request $request, Resultado $resultado): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($resultado->proyecto, $usuario);
        $this->exigirEdicion($resultado, $usuario);
        $resultado->delete();

        return response()->json(['message' => 'El resultado se envió a la Papelera.']);
    }

    public function subirEvidencia(Request $request, Resultado $resultado): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $resultado->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        $this->exigirEdicion($resultado, $usuario);
        $request->validate(['evidencias' => ['required', 'array', 'max:10'], ...$this->reglasArchivo()], $this->mensajesArchivo());

        foreach ($request->file('evidencias') as $archivo) {
            Archivos::guardar($archivo, $resultado, 'resultado', "proyectos/{$proyecto->id}/resultados/{$resultado->id}", 1);
        }

        return response()->json(['message' => 'Evidencia agregada.'], 201);
    }

    public function descargarEvidencia(Request $request, Resultado $resultado, Archivo $archivo): BinaryFileResponse
    {
        AccesoProyectos::verificar($resultado->proyecto, $request->user());
        $this->verificarEvidencia($resultado, $archivo);

        return Archivos::descargar($archivo, pathinfo($archivo->nombre_original, PATHINFO_FILENAME).' - '.$resultado->proyecto->codigo);
    }

    public function eliminarEvidencia(Request $request, Resultado $resultado, Archivo $archivo): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($resultado->proyecto, $usuario);
        $this->exigirEdicion($resultado, $usuario);
        $this->verificarEvidencia($resultado, $archivo);
        $archivo->delete();

        return response()->json(['message' => 'La evidencia se envió a la Papelera.']);
    }

    // ------------------------------------------------------------------

    private function validar(Request $request, Proyecto $proyecto, bool $conArchivos = true): array
    {
        $tipos = Catalogo::where('codigo', 'tipos_resultado')->value('id');
        $datos = $request->validate([
            'tipo_resultado_id' => ['required', 'integer', Rule::exists('catalogo_items', 'id')->where('catalogo_id', $tipos)->whereNull('deleted_at')],
            'titulo' => ['required', 'string', 'min:5', 'max:200'],
            'descripcion' => ['nullable', 'string', 'max:1000'],
            'fecha' => ['required', 'date', 'before_or_equal:'.now()->addYear()->toDateString()],
            'enlace' => ['nullable', 'url:http,https', 'max:255'],
            'proyecto_fase_id' => ['nullable', 'integer', Rule::exists('proyecto_fases', 'id')->where('proyecto_id', $proyecto->id)],
            'es_publico' => ['nullable', 'boolean'],
            'requiere_conformidad' => ['nullable', 'boolean'],
            ...($conArchivos ? ['evidencias' => ['nullable', 'array', 'max:10'], ...$this->reglasArchivo()] : []),
        ], [
            'tipo_resultado_id.required' => 'Elija el tipo de resultado.',
            'tipo_resultado_id.exists' => 'El tipo elegido no existe o fue desactivado.',
            'enlace.url' => 'El enlace debe ser una dirección web completa (https://...).',
            'proyecto_fase_id.exists' => 'La fase elegida no es de este proyecto.',
            ...$this->mensajesArchivo(),
        ], ['titulo' => 'título', 'descripcion' => 'descripción', 'fecha' => 'fecha', 'enlace' => 'enlace']);

        return collect($datos)->except('evidencias')->all();
    }

    private function reglasArchivo(): array
    {
        return ['evidencias.*' => ['file', 'mimes:'.self::EXTENSIONES, 'max:25600']];
    }

    private function mensajesArchivo(): array
    {
        return [
            'evidencias.*.mimes' => 'Tipo de archivo no permitido. Use PDF, Word, Excel, PowerPoint, ZIP, imagen, CSV o texto.',
            'evidencias.*.max' => 'Cada archivo no debe pesar más de 25 MB.',
            'evidencias.*.uploaded' => 'El servidor rechazó un archivo: supera el tamaño máximo que acepta ('.Archivos::limiteServidor().').',
        ];
    }

    private function tipos()
    {
        $catalogo = Catalogo::where('codigo', 'tipos_resultado')->first();

        return $catalogo ? $catalogo->items()->where('activo', true)->orderBy('orden')->orderBy('nombre')->get(['id', 'nombre']) : [];
    }

    private function verificarEvidencia(Resultado $resultado, Archivo $archivo): void
    {
        if ($archivo->archivable_type !== Resultado::class || $archivo->archivable_id !== $resultado->id) {
            abort(404, 'El archivo no pertenece a este resultado.');
        }
    }

    private function esAdministrador(User $usuario): bool
    {
        return AccesoProyectos::veTodos($usuario) && $usuario->puede('proyectos', 'editar');
    }

    /** El equipo y el administrador registran resultados en ejecucion o despues de culminar. */
    private function puedeRegistrar(Proyecto $proyecto, User $usuario): bool
    {
        if (! in_array($proyecto->estado, ['en_ejecucion', 'culminado'], true)) {
            return false;
        }
        $ctx = RolProyecto::contexto($proyecto, $usuario, 'proyectos');

        return $this->esAdministrador($usuario) || $ctx['es_jefe'] || $ctx['es_consultor'];
    }

    private function puedePublicar(Proyecto $proyecto, User $usuario): bool
    {
        return $this->esAdministrador($usuario) || FlujoEntregables::esJefePrincipal($proyecto, $usuario);
    }

    private function exigirRegistro(Proyecto $proyecto, User $usuario): void
    {
        if (! $this->puedeRegistrar($proyecto, $usuario)) {
            abort(403, in_array($proyecto->estado, ['en_ejecucion', 'culminado'], true)
                ? 'Solo el equipo del proyecto o el administrador registra resultados.'
                : 'El proyecto está "'.Proyecto::ESTADOS[$proyecto->estado].'": no se registran resultados.');
        }
    }

    /** Edita quien lo registro, el jefe principal o el administrador. */
    private function exigirEdicion(Resultado $resultado, User $usuario): void
    {
        $proyecto = $resultado->proyecto;
        $this->exigirRegistro($proyecto, $usuario);
        if ($resultado->created_by !== $usuario->id && ! $this->puedePublicar($proyecto, $usuario)) {
            abort(403, 'Solo quien registró el resultado, el '.mb_strtolower(etiqueta('cargo.jefe_principal')).' o el administrador puede cambiarlo.');
        }
    }

    private function formato(Resultado $r, Proyecto $proyecto, User $usuario): array
    {
        $edita = $this->puedeRegistrar($proyecto, $usuario) && ($r->created_by === $usuario->id || $this->puedePublicar($proyecto, $usuario));

        return [
            'id' => $r->id,
            'tipo_resultado_id' => $r->tipo_resultado_id,
            'tipo' => $r->tipo?->nombre,
            'titulo' => $r->titulo,
            'descripcion' => $r->descripcion,
            'fecha' => $r->fecha?->format('Y-m-d'),
            'enlace' => $r->enlace,
            'proyecto_fase_id' => $r->proyecto_fase_id,
            'fase' => $r->fase ? $r->fase->orden.'. '.$r->fase->nombre : null,
            'es_publico' => $r->es_publico,
            'requiere_conformidad' => $r->requiere_conformidad,
            'conformidad_estado' => $r->conformidad_estado,
            'autor' => $r->autor?->nombre_completo,
            'registrado_at' => $r->created_at?->format('Y-m-d H:i:s'),
            'evidencias' => $r->evidencias->map(fn (Archivo $a) => $a->resumen())->values(),
            'puede_editar' => $edita,
        ];
    }
}
