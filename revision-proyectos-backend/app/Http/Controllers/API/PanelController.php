<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\ActaParticipante;
use App\Models\CambioEquipo;
use App\Models\Conformidad;
use App\Models\CronogramaActividad;
use App\Models\CronogramaReprogramacion;
use App\Models\DeclaracionConflicto;
use App\Models\Entregable;
use App\Models\Proyecto;
use App\Models\ProyectoFase;
use App\Models\ProyectoIntegrante;
use App\Models\RegistroActividad;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Configuracion;
use App\Services\Conformidades;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Datos del panel de inicio segun el perfil activo:
 *  - administrador: indicadores generales, proyectos en riesgo, carga por jefe y alertas.
 *  - jefe: su bandeja de revision, sus proyectos y lo que tiene pendiente.
 *  - consultor: sus tareas, vencimientos, actividades y el avance de sus proyectos.
 */
class PanelController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $slug = $usuario->rolActivo()?->slug;
        $rol = AccesoProyectos::veTodos($usuario) ? 'administrador' : (in_array($slug, ['jefe', 'contraparte'], true) ? $slug : 'consultor');

        return response()->json([
            'rol' => $rol,
            'fecha' => now()->format('Y-m-d'),
            ...match ($rol) {
                'administrador' => $this->administrador($usuario),
                'jefe' => $this->jefe($usuario),
                'contraparte' => $this->contraparte($usuario),
                default => $this->consultor($usuario),
            },
        ]);
    }

    private function administrador(User $usuario): array
    {
        $enEjecucion = Proyecto::where('estado', 'en_ejecucion');
        $hoy = now()->toDateString();

        $riesgo = Proyecto::with(['fases', 'entidad:id,razon_social', 'integrantes.usuario:id,nombres,apellidos'])
            ->where('estado', 'en_ejecucion')->whereIn('semaforo', ['rojo', 'ambar'])
            ->orderByRaw("CASE semaforo WHEN 'rojo' THEN 0 ELSE 1 END")->orderBy('avance')->limit(8)->get();

        $porFase = ProyectoFase::activa()->whereHas('proyecto', fn ($q) => $q->where('estado', 'en_ejecucion'))
            ->selectRaw('orden, nombre, COUNT(*) as total')->groupBy('orden', 'nombre')->orderBy('orden')->get()
            ->map(fn ($f) => ['nombre' => $f->orden.'. '.$f->nombre, 'total' => (int) $f->total]);

        $carga = ProyectoIntegrante::where('tipo', 'jefe')->whereHas('proyecto', fn ($q) => $q->where('estado', 'en_ejecucion'))
            ->with('usuario:id,nombres,apellidos')->get()->groupBy('user_id')
            ->map(fn ($g) => ['nombre' => $g->first()->usuario?->nombre_completo, 'total' => $g->count()])
            ->sortByDesc('total')->take(8)->values();

        $conflictos = DeclaracionConflicto::where('tiene_conflicto', true)->whereNull('atendido_at')
            ->whereHas('integrante')->with('integrante.proyecto:id,codigo', 'integrante.usuario:id,nombres,apellidos')->get();
        $bloqueados = User::visiblesPara($usuario)->whereNotNull('bloqueado_hasta')->where('bloqueado_hasta', '>', now())->get(['id', 'nombres', 'apellidos', 'bloqueado_hasta']);
        $reprogramaciones = CronogramaReprogramacion::where('estado', 'pendiente')->count();
        $cambiosEquipo = CambioEquipo::with(['proyecto:id,codigo', 'usuario:id,nombres,apellidos', 'reemplazado:id,nombres,apellidos'])
            ->where('estado', 'pendiente')->orderBy('id')->get();

        $alertas = collect()
            ->merge($conflictos->map(fn ($d) => [
                'tono' => 'peligro', 'texto' => ($d->integrante->usuario?->nombre_completo ?? '').' declaró conflicto de interés en '.$d->integrante->proyecto?->codigo,
                'url' => '/proyectos/'.$d->integrante->proyecto_id.'?pestana=equipo',
            ]))
            ->merge($cambiosEquipo->map(fn ($c) => [
                'tono' => 'aviso', 'texto' => 'Piden '.$c->descripcion().' en '.$c->proyecto?->codigo,
                'url' => '/proyectos/'.$c->proyecto_id.'?pestana=equipo',
            ]))
            ->merge($bloqueados->map(fn ($u) => [
                'tono' => 'aviso', 'texto' => 'Cuenta bloqueada: '.$u->nombre_completo.' hasta las '.$u->bloqueado_hasta->format('H:i'), 'url' => '/usuarios',
            ]))
            ->merge($reprogramaciones ? [['tono' => 'aviso', 'texto' => "{$reprogramaciones} reprogramación(es) de cronograma esperan respuesta del jefe", 'url' => null]] : []);

        return [
            'kpis' => [
                'en_ejecucion' => (clone $enEjecucion)->count(),
                'total' => Proyecto::count(),
                'rojo' => (clone $enEjecucion)->where('semaforo', 'rojo')->count(),
                'ambar' => (clone $enEjecucion)->where('semaforo', 'ambar')->count(),
                'vencidos' => $this->vigentes(Entregable::query())->where('tipo', 'entregable')->where('estado', '!=', 'completado')
                    ->whereDate('fecha_limite', '<', $hoy)->whereHas('proyecto', fn ($q) => $q->where('estado', 'en_ejecucion'))->count(),
                'usuarios_activos' => User::visiblesPara($usuario)->where('estado', 'activo')->count(),
                'bloqueados' => $bloqueados->count(),
                'conflictos' => $conflictos->count(),
                'cambios_equipo' => $cambiosEquipo->count(),
            ],
            'proyectos_riesgo' => $riesgo->map(fn ($p) => $this->formatoProyecto($p))->values(),
            'por_fase' => $porFase,
            'carga_jefes' => $carga,
            'alertas' => $alertas->values(),
            'actividad' => RegistroActividad::with('usuario:id,nombres,apellidos')->visiblePara($usuario)->orderByDesc('id')->limit(6)->get()
                ->map(fn ($r) => [
                    'usuario' => $r->usuario ? $r->usuario->nombre_completo : 'Sistema',
                    'descripcion' => $r->descripcion,
                    'fecha' => $r->created_at?->format('Y-m-d H:i:s'),
                ]),
        ];
    }

    private function jefe(User $usuario): array
    {
        $proyectos = $this->misProyectos($usuario, 'jefe');
        $ids = $proyectos->pluck('id');
        $base = fn () => $this->vigentes(Entregable::whereIn('proyecto_id', $ids));
        $ultimoAutor = '(SELECT m.user_id FROM entregable_mensajes m WHERE m.entregable_id = entregables.id ORDER BY m.id DESC LIMIT 1)';

        $porRevisar = $base()->with(['proyecto:id,codigo', 'asignados:id,nombres,apellidos'])->where('tipo', 'entregable')->where('estado', 'revision')
            ->orderBy('updated_at')->limit(8)->get();

        return [
            'kpis' => [
                'proyectos' => $proyectos->where('estado', 'en_ejecucion')->count(),
                'por_revisar' => $base()->where('tipo', 'entregable')->where('estado', 'revision')->count(),
                'observados' => $base()->where('tipo', 'entregable')->where('estado', 'observado')->count(),
                'vencidos' => $base()->where('tipo', 'entregable')->where('estado', '!=', 'completado')->whereDate('fecha_limite', '<', now()->toDateString())->count(),
                'consultas' => $base()->where('tipo', 'consulta')->where('estado', '!=', 'completado')
                    ->whereRaw("COALESCE({$ultimoAutor}, 0) <> ?", [$usuario->id])->count(),
                'reprogramaciones' => CronogramaReprogramacion::where('estado', 'pendiente')
                    ->whereHas('actividad', fn ($a) => $a->whereIn('proyecto_id', $ids))->count(),
                'lecturas' => ActaParticipante::whereNull('lectura_at')->whereHas('acta', fn ($a) => $a->whereIn('proyecto_id', $ids))->count(),
            ],
            'por_revisar' => $porRevisar->map(fn ($e) => [
                'id' => $e->id, 'titulo' => $e->titulo, 'proyecto' => $e->proyecto?->codigo,
                'asignados' => $e->asignados->map->nombre_completo->values(), 'desde' => $e->updated_at?->format('Y-m-d H:i:s'),
            ]),
            'proyectos' => $proyectos->map(fn ($p) => $this->formatoProyecto($p))->values(),
            'proximas' => $this->proximasActividades(CronogramaActividad::whereIn('proyecto_id', $ids)),
        ];
    }

    private function consultor(User $usuario): array
    {
        $proyectos = $this->misProyectos($usuario, 'consultor');
        $ids = $proyectos->pluck('id');
        $mios = fn () => $this->vigentes(Entregable::whereIn('proyecto_id', $ids))->where('tipo', 'entregable')
            ->whereHas('asignados', fn ($a) => $a->where('users.id', $usuario->id));
        $hoy = now()->startOfDay();

        $tareas = $mios()->with('proyecto:id,codigo,estado')->where('estado', '!=', 'completado')
            ->orderByRaw('CASE WHEN fecha_limite IS NULL THEN 1 ELSE 0 END')->orderBy('fecha_limite')->limit(10)->get();

        return [
            'kpis' => [
                'pendientes' => $mios()->where('estado', 'pendiente')->count(),
                'observados' => $mios()->where('estado', 'observado')->count(),
                'revision' => $mios()->where('estado', 'revision')->count(),
                'completados' => $mios()->where('estado', 'completado')->count(),
            ],
            'tareas' => $tareas->map(fn ($e) => [
                'id' => $e->id, 'titulo' => $e->titulo, 'proyecto' => $e->proyecto?->codigo, 'estado' => $e->estado,
                'estado_nombre' => Entregable::ESTADOS[$e->estado], 'fecha_limite' => $e->fecha_limite?->format('Y-m-d'),
                'dias_restantes' => $e->fecha_limite ? (int) $hoy->diffInDays($e->fecha_limite, false) : null,
            ]),
            'proyectos' => $proyectos->map(fn ($p) => $this->formatoProyecto($p))->values(),
            'proximas' => $this->proximasActividades(CronogramaActividad::whereIn('proyecto_id', $ids)->where('responsable_id', $usuario->id)),
        ];
    }

    /** Contraparte: los proyectos de su entidad y lo que espera su conformidad. */
    private function contraparte(User $usuario): array
    {
        $proyectos = AccesoProyectos::filtrar(Proyecto::query(), $usuario)
            ->with(['fases', 'entidad:id,razon_social', 'integrantes.usuario:id,nombres,apellidos'])->orderByDesc('id')->get();
        $ids = $proyectos->pluck('id');
        $conformidades = fn () => Conformidad::whereIn('proyecto_id', $ids);

        return [
            'kpis' => [
                'proyectos' => $proyectos->where('estado', 'en_ejecucion')->count(),
                'pendientes' => $conformidades()->where('estado', 'pendiente')->count(),
                'otorgadas' => $conformidades()->where('estado', 'otorgada')->count(),
                'observadas' => $conformidades()->where('estado', 'observada')->count(),
            ],
            'pendientes' => $conformidades()->where('estado', 'pendiente')->with(['proyecto:id,codigo', 'conformable', 'solicitante:id,nombres,apellidos'])
                ->orderBy('solicitada_at')->limit(10)->get()->map(fn (Conformidad $c) => [
                    'id' => $c->id,
                    'tipo' => $c->tipo(),
                    'descripcion' => Conformidades::descripcion($c),
                    'proyecto_id' => $c->proyecto_id,
                    'proyecto' => $c->proyecto?->codigo,
                    'solicitada_por' => $c->solicitante?->nombre_completo,
                    'solicitada_at' => $c->solicitada_at?->format('Y-m-d H:i:s'),
                ]),
            'recientes' => $conformidades()->where('estado', '!=', 'pendiente')->with(['proyecto:id,codigo', 'conformable', 'respondedor:id,nombres,apellidos'])
                ->orderByDesc('respondida_at')->limit(5)->get()->map(fn (Conformidad $c) => [
                    'id' => $c->id,
                    'descripcion' => Conformidades::descripcion($c),
                    'proyecto_id' => $c->proyecto_id,
                    'proyecto' => $c->proyecto?->codigo,
                    'estado' => $c->estado,
                    'estado_nombre' => Conformidad::ESTADOS[$c->estado] ?? $c->estado,
                    'respondida_por' => $c->respondedor?->nombre_completo,
                    'respondida_at' => $c->respondida_at?->format('Y-m-d H:i:s'),
                ]),
            'proyectos' => $proyectos->map(fn ($p) => $this->formatoProyecto($p))->values(),
        ];
    }

    // ------------------------------------------------------------------

    /** Solo entregables del ciclo vigente de su fase. */
    private function vigentes(Builder $consulta): Builder
    {
        return $consulta->whereHas('fase', fn ($f) => $f->whereColumn('proyecto_fases.ciclo_actual', 'entregables.ciclo'));
    }

    private function misProyectos(User $usuario, string $tipo)
    {
        return Proyecto::with(['fases', 'entidad:id,razon_social', 'integrantes.usuario:id,nombres,apellidos'])
            ->whereIn('estado', ['en_ejecucion', 'suspendido'])
            ->whereHas('integrantes', fn ($i) => $i->where('user_id', $usuario->id)->where('tipo', $tipo))
            ->orderByRaw("CASE semaforo WHEN 'rojo' THEN 0 WHEN 'ambar' THEN 1 ELSE 2 END")->orderByDesc('id')->get();
    }

    /** Actividades e hitos sin completar que empiezan o terminan en los proximos 15 dias (o ya vencieron). */
    private function proximasActividades(Builder $consulta)
    {
        $dias = max(15, (int) Configuracion::valor('semaforo.ambar_dias', 5));

        return $consulta->with('proyecto:id,codigo,estado')->where('avance', '<', 100)
            ->whereHas('proyecto', fn ($p) => $p->where('estado', 'en_ejecucion'))
            ->whereDate('fecha_inicio', '<=', now()->addDays($dias)->toDateString())
            ->orderBy('fecha_fin')->limit(8)->get()
            ->map(fn ($a) => [
                'id' => $a->id, 'nombre' => $a->nombre, 'es_hito' => $a->es_hito, 'proyecto' => $a->proyecto?->codigo, 'proyecto_id' => $a->proyecto_id,
                'fecha_inicio' => $a->fecha_inicio->format('Y-m-d'), 'fecha_fin' => $a->fecha_fin->format('Y-m-d'),
                'avance' => $a->avance, 'estado' => $a->estado(), 'estado_nombre' => CronogramaActividad::ESTADOS[$a->estado()],
            ]);
    }

    private function formatoProyecto(Proyecto $p): array
    {
        $fase = $p->faseActual();

        return [
            'id' => $p->id,
            'codigo' => $p->codigo,
            'titulo' => $p->titulo,
            'entidad' => $p->entidad?->razon_social,
            'estado' => $p->estado,
            'estado_nombre' => Proyecto::ESTADOS[$p->estado] ?? $p->estado,
            'fase' => $fase ? $fase->orden.'. '.$fase->nombre : null,
            'avance' => $p->avance,
            'semaforo' => $p->semaforo,
            'jefe' => $p->integrantes->firstWhere('cargo', 'jefe_principal')?->usuario?->nombre_completo,
        ];
    }
}
