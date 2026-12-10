<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Archivo;
use App\Models\Conformidad;
use App\Models\Entregable;
use App\Models\EntregableMensaje;
use App\Models\Proyecto;
use App\Models\Resultado;
use App\Services\AccesoProyectos;
use App\Services\Archivos;
use App\Services\Conformidades;
use App\Services\ModulosOpcionales;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Pestana Conformidades del proyecto (modulo opcional "contraparte"): lista, solicitud,
 * respuesta de la contraparte y descarga de los archivos entregados que ella revisa.
 */
class ConformidadController extends Controller
{
    public function index(Request $request, Proyecto $proyecto): JsonResponse
    {
        ModulosOpcionales::exigir('contraparte');
        AccesoProyectos::verificar($proyecto, $request->user());

        return response()->json(Conformidades::listaProyecto($proyecto, $request->user()));
    }

    public function solicitar(Request $request, Proyecto $proyecto): JsonResponse
    {
        ModulosOpcionales::exigir('contraparte');
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        if (! Conformidades::puedeSolicitar($proyecto, $usuario)) {
            abort(403, 'Solo el administrador o un '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto puede pedir conformidad.');
        }
        if ($proyecto->estado !== 'en_ejecucion') {
            abort(422, 'El proyecto está "'.(Proyecto::ESTADOS[$proyecto->estado] ?? $proyecto->estado).'": ya no se piden conformidades.');
        }

        $datos = $request->validate([
            'tipo' => ['required', Rule::in(array_keys(Conformidad::TIPOS))],
            'id' => ['required_unless:tipo,cierre', 'nullable', 'integer'],
            'mensaje' => ['nullable', 'string', 'max:1000'],
        ], ['tipo.in' => 'Tipo de conformidad no válido.']);

        $item = match ($datos['tipo']) {
            'entregable' => Entregable::where('proyecto_id', $proyecto->id)->find($datos['id']),
            'resultado' => Resultado::where('proyecto_id', $proyecto->id)->find($datos['id']),
            'cierre' => $proyecto,
        };
        if (! $item) {
            abort(404, 'No se encontró lo que quiere someter a conformidad.');
        }

        $conformidad = Conformidades::solicitar($proyecto, $datos['tipo'], $item, $usuario, $datos['mensaje'] ?? null);

        return response()->json([
            'message' => 'Se pidió la conformidad '.Conformidades::delItem($conformidad).'. La '.mb_strtolower(etiqueta('rol.contraparte')).' recibirá un aviso.',
        ], 201);
    }

    public function responder(Request $request, Conformidad $conformidad): JsonResponse
    {
        ModulosOpcionales::exigir('contraparte');
        $usuario = $request->user();
        $proyecto = $conformidad->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        if (! Conformidades::puedeResponder($proyecto, $usuario)) {
            abort(403, 'Solo la '.mb_strtolower(etiqueta('rol.contraparte')).' de la entidad puede responder una conformidad.');
        }

        $datos = $request->validate([
            'estado' => ['required', Rule::in(['otorgada', 'observada'])],
            'comentario' => ['required_if:estado,observada', 'nullable', 'string', 'max:2000'],
        ], [
            'comentario.required_if' => 'Explique qué observa: el equipo necesita saber qué corregir.',
        ]);

        $culmino = Conformidades::responder($conformidad, $usuario, $datos['estado'], $datos['comentario'] ?? null);

        return response()->json([
            'message' => ($datos['estado'] === 'otorgada' ? 'Conformidad otorgada' : 'Conformidad observada').' para '.Conformidades::descripcion($conformidad).'.'
                .($culmino ? ' El proyecto culminó.' : ''),
        ]);
    }

    /** Sin contraparte con acceso (o con el modulo apagado), el administrador culmina el proyecto. */
    public function culminar(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::exigirAdministracion($usuario);
        if (! Conformidades::esperaCierre($proyecto)) {
            abort(422, 'Solo se culmina a mano un proyecto en ejecución con todas sus fases aprobadas.');
        }
        if (Conformidades::exigeCierre($proyecto)) {
            abort(422, 'La entidad tiene '.mb_strtolower(etiqueta('rol.contraparte')).' con acceso: el proyecto culmina cuando ella otorga la conformidad de cierre.');
        }
        Conformidades::culminar($proyecto, 'por decisión del administrador (sin '.mb_strtolower(etiqueta('rol.contraparte')).' que otorgue el cierre)');

        return response()->json(['message' => 'El proyecto '.$proyecto->codigo.' culminó.']);
    }

    /** Archivo entregado de un entregable marcado (lo que la contraparte revisa). */
    public function descargarArchivo(Request $request, Entregable $entregable, Archivo $archivo): BinaryFileResponse
    {
        ModulosOpcionales::exigir('contraparte');
        AccesoProyectos::verificar($entregable->proyecto, $request->user());
        $mensaje = $archivo->archivable_type === EntregableMensaje::class ? EntregableMensaje::find($archivo->archivable_id) : null;
        if (! $entregable->requiere_conformidad || ! $mensaje || $mensaje->entregable_id !== $entregable->id || $archivo->categoria !== 'adjunto') {
            abort(404, 'El archivo no pertenece a este entregable.');
        }

        return Archivos::descargar($archivo, pathinfo($archivo->nombre_original, PATHINFO_FILENAME).' - '.$entregable->proyecto->codigo.' - v'.$archivo->version);
    }
}
