<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\DeclaracionConflicto;
use App\Models\Proyecto;
use App\Services\AccesoProyectos;
use App\Services\CambiosEquipo;
use App\Services\EquipoProyecto;
use App\Services\FlujoEntregables;
use App\Services\Notificador;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Equipo del proyecto y declaraciones de conflicto de interes.
 */
class ProyectoEquipoController extends Controller
{
    /** Cambia el equipo (administrador). Los retirados quedan en el historial. */
    public function actualizar(Request $request, Proyecto $proyecto): JsonResponse
    {
        AccesoProyectos::exigirAdministracion($request->user());
        if (in_array($proyecto->estado, ['culminado', 'archivado'], true)) {
            abort(422, 'El proyecto está '.mb_strtolower(Proyecto::ESTADOS[$proyecto->estado]).' y su equipo ya no se puede cambiar.');
        }

        $datos = $request->validate([
            'jefe_principal_id' => ['nullable', 'integer'],
            'co_jefe_id' => ['nullable', 'integer'],
            'consultores' => ['nullable', 'array', 'max:10'],
            'consultores.*.user_id' => ['nullable', 'integer'],
            'consultores.*.principal' => ['nullable', 'boolean'],
        ]);

        $equipo = EquipoProyecto::validar($datos, $proyecto->estado !== 'borrador');
        $antes = EquipoProyecto::actual($proyecto);
        DB::transaction(function () use ($proyecto, $equipo, $antes) {
            EquipoProyecto::sincronizar($proyecto, $equipo);
            // Decision D3: el cambio directo del administrador queda en el historial como aprobado.
            if ($proyecto->estado !== 'borrador') {
                CambiosEquipo::registrarDirectos($proyecto, $antes, $equipo, 'Cambio directo del administrador.');
            }
            FlujoEntregables::asegurarProyecto($proyecto);
            FlujoEntregables::sincronizarAsignados($proyecto);
        });

        return response()->json(['message' => 'Equipo actualizado. Si asignó un nuevo jefe, deberá declarar si tiene conflicto de interés.']);
    }

    /** El jefe asignado declara si tiene o no conflicto de interes. */
    public function declarar(Request $request, Proyecto $proyecto): JsonResponse
    {
        AccesoProyectos::verificar($proyecto, $request->user());

        $integrante = $proyecto->integrantes()->where('user_id', $request->user()->id)->where('tipo', 'jefe')->with('declaracion')->first();
        $declaracion = $integrante?->declaracion;
        if (! $declaracion) {
            abort(403, 'Solo el '.mb_strtolower(etiqueta('rol.jefe')).' asignado al proyecto puede declarar conflicto de interés.');
        }
        if ($declaracion->tiene_conflicto !== null) {
            abort(422, 'Usted ya presentó su declaración para este proyecto.');
        }

        $datos = $request->validate([
            'tiene_conflicto' => ['required', 'boolean'],
            'descripcion' => ['nullable', 'required_if:tiene_conflicto,true', 'string', 'min:10', 'max:2000'],
        ], [
            'descripcion.required_if' => 'Describa el conflicto de interés (relación con la entidad o el equipo).',
            'descripcion.min' => 'Describa el conflicto con al menos 10 caracteres.',
        ], ['descripcion' => 'descripción']);

        $declaracion->update([
            'tiene_conflicto' => $datos['tiene_conflicto'],
            'descripcion' => $datos['tiene_conflicto'] ? $datos['descripcion'] : null,
            'declarado_at' => now(),
        ]);

        if ($datos['tiene_conflicto']) {
            Notificador::enviar(Notificador::administradores(), 'conflicto_declarado',
                $request->user()->nombre_completo.' declaró conflicto de interés en '.$proyecto->codigo, $datos['descripcion'],
                '/proyectos/'.$proyecto->id.'?pestana=equipo', $proyecto);
        }

        return response()->json([
            'message' => $datos['tiene_conflicto']
                ? 'Declaración registrada. Un administrador revisará el conflicto y decidirá si se le reasigna.'
                : 'Declaración registrada: sin conflicto de interés.',
        ]);
    }

    /** El administrador deja constancia de lo que decidio sobre un conflicto declarado. */
    public function atender(Request $request, Proyecto $proyecto, DeclaracionConflicto $declaracion): JsonResponse
    {
        AccesoProyectos::exigirAdministracion($request->user());
        if ($declaracion->integrante?->proyecto_id !== $proyecto->id) {
            abort(404, 'La declaración no pertenece a este proyecto.');
        }
        if ($declaracion->estado() !== 'con_conflicto') {
            abort(422, 'Esta declaración no tiene un conflicto pendiente de atender.');
        }

        $datos = $request->validate([
            'resolucion' => ['required', 'string', 'min:10', 'max:500'],
        ], ['resolucion.required' => 'Indique qué se decidió (por ejemplo, la reasignación).'], ['resolucion' => 'resolución']);

        $declaracion->update(['resolucion' => $datos['resolucion'], 'atendido_por' => $request->user()->id, 'atendido_at' => now()]);
        Notificador::enviar($declaracion->integrante->user_id, 'conflicto_atendido', 'Se atendió su conflicto de interés en '.$proyecto->codigo,
            $datos['resolucion'], '/proyectos/'.$proyecto->id.'?pestana=equipo', $proyecto);

        return response()->json(['message' => 'Conflicto marcado como atendido.']);
    }
}
