<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\AsistenteAlias;
use App\Models\Entidad;
use App\Models\Proyecto;
use App\Models\User;
use App\Services\Asistente;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Asistente tipo chat (interpretacion por reglas en el cliente). Todo es de solo lectura,
 * salvo la memoria del buscador (alias). El alcance lo aplica App\Services\Asistente con las
 * mismas reglas que la API (AccesoProyectos, permisos por modulo y ciclo vigente).
 */
class AsistenteController extends Controller
{
    /** Tipos de lista y el modulo que exige cada uno. */
    private const LISTAS = [
        'vencimientos' => 'entregables',
        'revision' => 'entregables',
        'cronograma' => 'proyectos',
        'acuerdos' => 'actas',
        'constancias' => 'proyectos',
    ];

    public function resumen(Request $request): JsonResponse
    {
        return response()->json(Asistente::resumen($request->user()));
    }

    public function contexto(Request $request, Proyecto $proyecto): JsonResponse
    {
        return response()->json(Asistente::contexto($proyecto, $request->user()));
    }

    public function indice(Request $request): JsonResponse
    {
        return response()->json(Asistente::indice($request->user()));
    }

    /** Listas con periodo: vencimientos, revision, cronograma, acuerdos y constancias. */
    public function listado(Request $request, string $tipo): JsonResponse
    {
        if (! isset(self::LISTAS[$tipo])) {
            abort(404, 'El asistente no conoce la consulta "'.$tipo.'".');
        }
        $usuario = $request->user();
        $datos = $request->validate([
            'desde' => ['nullable', 'date_format:Y-m-d'],
            'hasta' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:desde'],
            'proyecto_id' => ['nullable', 'integer'],
            'modo' => ['nullable', Rule::in(['pendientes', 'ultima', 'proximos', 'atrasadas'])],
            'codigo' => ['nullable', 'string', 'max:30'],
        ], [
            'desde.date_format' => 'La fecha "desde" no es válida (use AAAA-MM-DD).',
            'hasta.date_format' => 'La fecha "hasta" no es válida (use AAAA-MM-DD).',
            'hasta.after_or_equal' => 'La fecha "hasta" no puede ser anterior a "desde".',
            'modo.in' => 'El modo de la consulta no es válido.',
        ]);

        // Verificar un codigo de constancia es publico (como el portal): no exige modulo.
        $verificacion = $tipo === 'constancias' && ! empty($datos['codigo']);
        $modulo = self::LISTAS[$tipo];
        if (! $verificacion && ! $usuario->puede($modulo, 'ver')) {
            abort(403, 'No tiene permiso para ver el módulo "'.etiqueta('menu.'.$modulo).'".');
        }
        if (in_array($tipo, ['vencimientos', 'revision', 'acuerdos'], true) && Asistente::perfil($usuario) === 'contraparte') {
            abort(403, 'Esta consulta es del equipo del proyecto y no está disponible para el perfil '.mb_strtolower(etiqueta('rol.contraparte')).'.');
        }
        $proyectoId = isset($datos['proyecto_id']) ? (int) $datos['proyecto_id'] : null;
        if ($proyectoId && ! Asistente::proyectos($usuario)->whereKey($proyectoId)->exists()) {
            abort(404, 'El proyecto no existe o no está asignado a usted.');
        }
        $desde = $datos['desde'] ?? null;
        $hasta = $datos['hasta'] ?? null;

        return response()->json(match ($tipo) {
            'vencimientos' => Asistente::vencimientos($usuario, $desde, $hasta, $proyectoId),
            'revision' => Asistente::revision($usuario),
            'cronograma' => Asistente::cronograma($usuario, $desde, $hasta, $proyectoId, ($datos['modo'] ?? null) === 'atrasadas'),
            'acuerdos' => Asistente::acuerdos($usuario, in_array($datos['modo'] ?? null, ['ultima', 'proximos'], true) ? $datos['modo'] : 'pendientes', $desde, $hasta, $proyectoId),
            'constancias' => Asistente::constancias($usuario, $datos['codigo'] ?? null, $desde, $hasta),
        });
    }

    public function usuario(Request $request, User $usuario): JsonResponse
    {
        return response()->json(Asistente::usuario($usuario, $request->user()));
    }

    public function entidad(Request $request, Entidad $entidad): JsonResponse
    {
        return response()->json(Asistente::entidad($entidad, $request->user()));
    }

    public function alias(Request $request): JsonResponse
    {
        return response()->json(Asistente::alias($request->user()));
    }

    public function aprender(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'termino' => ['required', 'string', 'max:200'],
            'tipo' => ['required', Rule::in(AsistenteAlias::TIPOS)],
            'id' => ['required', 'integer', 'min:1'],
        ], [
            'termino.required' => 'Falta el término buscado.',
            'tipo.in' => 'El tipo de registro no es válido (proyecto, entidad o usuario).',
            'id.required' => 'Falta el registro elegido.',
        ]);
        $alias = Asistente::aprender($request->user(), $datos['termino'], $datos['tipo'], (int) $datos['id']);

        return response()->json(['message' => 'Búsqueda recordada.', 'termino' => $alias->termino, 'usos' => $alias->usos]);
    }
}
