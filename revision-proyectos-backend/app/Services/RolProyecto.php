<?php

namespace App\Services;

use App\Models\Proyecto;
use App\Models\User;

/**
 * Que puede hacer una persona dentro de un proyecto segun su cargo en el
 * equipo. El administrador gestiona si su rol tiene "editar" en el modulo.
 */
class RolProyecto
{
    /**
     * @return array{rol: ?string, es_jefe: bool, es_consultor: bool, es_principal: bool, gestiona: bool, aprueba: bool, reabre: bool}
     */
    public static function contexto(Proyecto $proyecto, User $usuario, string $modulo): array
    {
        $esAdmin = AccesoProyectos::veTodos($usuario);
        $rol = $esAdmin ? null : FlujoEntregables::rolEnProyecto($proyecto, $usuario);
        $adminEditor = $esAdmin && $usuario->puede($modulo, 'editar');
        $principal = $rol === 'jefe' && FlujoEntregables::esJefePrincipal($proyecto, $usuario);

        return [
            'rol' => $esAdmin ? 'administrador' : $rol,
            'es_jefe' => $rol === 'jefe',
            'es_consultor' => $rol === 'consultor',
            'es_principal' => $principal,
            'gestiona' => $adminEditor || $rol === 'jefe',
            'aprueba' => $principal,
            'reabre' => $principal || $adminEditor,
        ];
    }

    /**
     * Un jefe no evalua (observa, califica ni aprueba fases) mientras su declaracion de
     * conflicto de interes este pendiente, o si declaro conflicto y el administrador
     * aun no lo atiende.
     */
    public static function exigirSinConflicto(Proyecto $proyecto, User $usuario): void
    {
        $integrante = $proyecto->integrantes()->where('user_id', $usuario->id)->where('tipo', 'jefe')->with('declaracion')->first();
        $estado = $integrante?->declaracion?->estado();
        if ($estado === 'pendiente') {
            abort(422, 'Antes de revisar o calificar, declare si tiene conflicto de interés en este proyecto: use el aviso que aparece en la ficha del proyecto.');
        }
        if ($estado === 'con_conflicto') {
            abort(422, 'Declaró un conflicto de interés en este proyecto. Hasta que un administrador lo atienda, no puede revisar ni calificar.');
        }
    }

    /** Aborta si el proyecto no admite cambios (estados permitidos). */
    public static function exigirEstado(Proyecto $proyecto, array $estados, string $que): void
    {
        if (! in_array($proyecto->estado, $estados, true)) {
            abort(422, 'El proyecto está "'.(Proyecto::ESTADOS[$proyecto->estado] ?? $proyecto->estado).'": '.$que);
        }
    }
}
