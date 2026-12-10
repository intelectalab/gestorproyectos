<?php

namespace App\Services;

use App\Models\Entregable;
use App\Models\EntregableEstado;
use App\Models\FaseEntregableBase;
use App\Models\Proyecto;
use App\Models\ProyectoFase;
use App\Models\User;

/**
 * Reglas del ciclo de vida de los entregables y del rol de cada persona
 * dentro de un proyecto.
 */
class FlujoEntregables
{
    /** 'jefe' | 'consultor' | null segun el equipo vigente del proyecto. */
    public static function rolEnProyecto(Proyecto $proyecto, User $usuario): ?string
    {
        return $proyecto->integrantes()->where('user_id', $usuario->id)->value('tipo');
    }

    public static function esJefePrincipal(Proyecto $proyecto, User $usuario): bool
    {
        return $proyecto->integrantes()->where('user_id', $usuario->id)->where('cargo', 'jefe_principal')->exists();
    }

    /**
     * Copia los entregables de la plantilla al ciclo actual de una fase en curso.
     * Se copian una sola vez por ciclo: si la plantilla cambia despues, el ciclo en
     * curso no se altera (los cambios llegan a las fases o ciclos que empiecen luego).
     */
    public static function asegurarBase(ProyectoFase $fase): void
    {
        $proyecto = $fase->proyecto;
        if (! $proyecto || $proyecto->estado !== 'en_ejecucion' || ! $fase->esActiva() || ! $fase->fase_id) {
            return;
        }

        $yaCopiados = Entregable::withTrashed()->where('proyecto_fase_id', $fase->id)->where('ciclo', $fase->ciclo_actual)
            ->whereNotNull('fase_entregable_base_id')->exists();
        if ($yaCopiados) {
            return;
        }
        $consultores = $proyecto->integrantes()->where('tipo', 'consultor')->pluck('user_id')->all();
        // Los de etica solo si el proyecto involucra personas y el modulo esta encendido.
        $conEtica = $proyecto->involucra_personas && ModulosOpcionales::activo('etica');

        foreach (FaseEntregableBase::where('fase_id', $fase->fase_id)->orderBy('orden')->get() as $base) {
            if ($base->solo_si_etica && ! $conEtica) {
                continue;
            }
            $entregable = Entregable::create([
                'proyecto_id' => $proyecto->id,
                'proyecto_fase_id' => $fase->id,
                'ciclo' => $fase->ciclo_actual,
                'tipo' => 'entregable',
                'titulo' => $base->nombre,
                'tipo_entregable_id' => $base->tipo_entregable_id,
                'fecha_limite' => $fase->fecha_fin,
                'obligatorio' => $base->obligatorio,
                'requiere_conformidad' => $base->requiere_conformidad && ModulosOpcionales::activo('contraparte'),
                'rubrica_id' => $proyecto->rubrica_id,
                'estado' => 'pendiente',
                'fase_entregable_base_id' => $base->id,
            ]);
            RelacionLogica::sincronizar($entregable->asignados(), $consultores);
        }
    }

    /** Asegura los entregables de la fase en curso de un proyecto. */
    public static function asegurarProyecto(Proyecto $proyecto): void
    {
        $fase = $proyecto->fases()->activa()->first();
        if ($fase) {
            self::asegurarBase($fase);
        }
    }

    /** Los entregables de plantilla abiertos siguen al equipo: se asignan a los consultores vigentes. */
    public static function sincronizarAsignados(Proyecto $proyecto): void
    {
        $consultores = $proyecto->integrantes()->where('tipo', 'consultor')->pluck('user_id')->all();
        Entregable::where('proyecto_id', $proyecto->id)->whereNotNull('fase_entregable_base_id')
            ->where('estado', '!=', 'completado')->get()
            ->each(fn ($e) => RelacionLogica::sincronizar($e->asignados(), $consultores));
    }

    /** Cambia el estado, deja historial y recalcula el avance del proyecto. */
    public static function cambiarEstado(Entregable $entregable, string $nuevo, ?User $usuario, ?int $mensajeId = null, ?string $comentario = null): void
    {
        $anterior = $entregable->estado;
        if ($anterior === $nuevo) {
            return;
        }

        $entregable->forceFill([
            'estado' => $nuevo,
            'completado_at' => $nuevo === 'completado' ? now() : null,
            'nota' => $nuevo === 'completado' ? $entregable->nota : ($anterior === 'completado' ? null : $entregable->nota),
        ])->saveQuietly();

        EntregableEstado::create([
            'entregable_id' => $entregable->id,
            'estado_anterior' => $anterior,
            'estado_nuevo' => $nuevo,
            'user_id' => $usuario?->id,
            'mensaje_id' => $mensajeId,
            'comentario' => $comentario ? mb_substr($comentario, 0, 500) : null,
            'created_at' => now(),
        ]);

        $descripcion = $entregable->esConsulta()
            ? ($nuevo === 'completado' ? 'Cerró' : 'Reabrió').' la consulta "'.$entregable->titulo.'"'
            : 'Cambió "'.$entregable->titulo.'" de '.Entregable::ESTADOS[$anterior].' a '.Entregable::ESTADOS[$nuevo];
        Actividad::registrar('entregables', 'estado', $descripcion.' ('.($entregable->proyecto?->codigo ?? '').')',
            $entregable, ['estado' => $anterior], ['estado' => $nuevo]);

        AvanceProyecto::recalcular($entregable->proyecto);
        self::notificarEstado($entregable, $anterior, $nuevo, $usuario, $comentario);
    }

    /** Avisa al jefe cuando le entregan y al consultor cuando lo observan, completan o reabren. */
    private static function notificarEstado(Entregable $entregable, string $anterior, string $nuevo, ?User $usuario, ?string $comentario): void
    {
        if ($entregable->esConsulta()) {
            return;
        }
        $proyecto = $entregable->proyecto;
        $url = '/entregables/'.$entregable->id;
        $quien = $usuario?->nombre_completo ?? 'El sistema';
        $asignados = $entregable->asignados()->pluck('users.id');

        match (true) {
            $nuevo === 'revision' => Notificador::enviar(Notificador::equipo($proyecto, 'jefe'), 'entregable_entregado',
                $quien.' entregó "'.$entregable->titulo.'" para revisión', $comentario, $url, $proyecto),
            $nuevo === 'observado' && $anterior === 'completado' => Notificador::enviar($asignados, 'entregable_reabierto',
                'Se reabrió "'.$entregable->titulo.'"', $comentario, $url, $proyecto),
            $nuevo === 'observado' => Notificador::enviar($asignados, 'entregable_observado',
                $quien.' observó "'.$entregable->titulo.'"', $comentario, $url, $proyecto),
            $nuevo === 'completado' => Notificador::enviar($asignados, 'entregable_completado',
                '"'.$entregable->titulo.'" quedó completado'.($entregable->nota !== null ? ' con nota '.number_format((float) $entregable->nota, 2) : ''),
                $comentario, $url, $proyecto),
            default => null,
        };
    }
}
