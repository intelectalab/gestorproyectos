<?php

namespace App\Services;

use App\Models\Proyecto;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * Alcance de los proyectos: el administrador (o superadministrador) ve todos;
 * el jefe y el consultor solo los proyectos en los que estan asignados; la
 * contraparte, los de su entidad en ejecucion o culminados (si el modulo esta encendido).
 */
class AccesoProyectos
{
    public static function veTodos(User $usuario): bool
    {
        return $usuario->es_superadmin || $usuario->rolActivo()?->slug === 'administrador';
    }

    public static function esContraparte(User $usuario): bool
    {
        return ! $usuario->es_superadmin && $usuario->rolActivo()?->slug === 'contraparte';
    }

    /** Entidad que representa la contraparte (null si no tiene perfil o el modulo esta apagado). */
    public static function entidadContraparte(User $usuario): ?int
    {
        if (! self::esContraparte($usuario) || ! ModulosOpcionales::activo('contraparte')) {
            return null;
        }

        return $usuario->perfilContraparte()->value('entidad_id');
    }

    /**
     * Crear, editar, cambiar estado, equipo o visibilidad y enviar a la Papelera es tarea de la
     * administracion, aunque a otro perfil se le marque "editar" en el modulo Proyectos.
     */
    public static function exigirAdministracion(User $usuario): void
    {
        if (! self::veTodos($usuario)) {
            abort(403, 'Solo un administrador puede gestionar los datos del proyecto, su equipo, su estado y su publicación.');
        }
    }

    /** Limita una consulta de proyectos a lo que el usuario puede ver. */
    public static function filtrar(Builder $consulta, User $usuario): Builder
    {
        if (self::veTodos($usuario)) {
            return $consulta;
        }

        $tipo = $usuario->rolActivo()?->slug;
        if ($tipo === 'contraparte') {
            $entidad = self::entidadContraparte($usuario);

            return $entidad
                ? $consulta->where('entidad_id', $entidad)->whereIn('estado', ['en_ejecucion', 'culminado'])
                : $consulta->whereRaw('1 = 0');
        }

        return $consulta->whereHas('integrantes', fn ($q) => $q->where('user_id', $usuario->id)
            ->when(in_array($tipo, ['jefe', 'consultor'], true), fn ($w) => $w->where('tipo', $tipo)));
    }

    /** Aborta con 404 si el proyecto no esta en el alcance del usuario (no revela que existe). */
    public static function verificar(Proyecto $proyecto, User $usuario): void
    {
        if (! self::filtrar(Proyecto::whereKey($proyecto->id), $usuario)->exists()) {
            abort(404, 'El proyecto no existe o no está asignado a usted.');
        }
    }
}
