<?php

namespace App\Services;

use App\Models\Acta;
use App\Models\ActaAcuerdo;
use App\Models\AsistenteAlias;
use App\Models\Constancia;
use App\Models\CronogramaActividad;
use App\Models\Entidad;
use App\Models\Entregable;
use App\Models\Indicador;
use App\Models\Proyecto;
use App\Models\ProyectoFase;
use App\Models\ProyectoIntegrante;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Consultas de solo lectura del asistente. Reutiliza las reglas de acceso de la API:
 *  - proyectos: AccesoProyectos::filtrar (Papelera excluida por el borrado logico);
 *  - entregables: el mismo alcance de la bandeja (el consultor solo ve los asignados) y solo
 *    el ciclo vigente de cada fase, como el panel;
 *  - cada seccion exige el permiso "ver" del modulo (entregables, actas, usuarios, entidades).
 *
 * Criterio de estados del proyecto:
 *  - busqueda, indice, ficha y conteos: todos los estados que el usuario ve en Proyectos
 *    (borrador y archivado incluidos, con su estado a la vista);
 *  - listas operativas (vencimientos, revision, actividades atrasadas, acuerdos pendientes):
 *    solo proyectos en ejecucion, igual que el panel y los avisos de vencimiento.
 */
class Asistente
{
    /** Estados donde hay trabajo en curso (listas operativas). */
    public const OPERATIVOS = ['en_ejecucion'];

    /** Tope de filas por lista (las respuestas del chat son cortas). */
    public const MAX_FILAS = 25;

    /** administrador | jefe | consultor | contraparte (igual que el panel). */
    public static function perfil(User $usuario): string
    {
        $slug = $usuario->rolActivo()?->slug;

        return AccesoProyectos::veTodos($usuario) ? 'administrador' : (in_array($slug, ['jefe', 'contraparte'], true) ? $slug : 'consultor');
    }

    public static function proyectos(User $usuario): Builder
    {
        // Sin permiso para ver Proyectos el asistente no muestra ninguno (ni en el indice, resumen o personas).
        return AccesoProyectos::filtrar(Proyecto::query(), $usuario)
            ->when(! $usuario->puede('proyectos', 'ver'), fn ($q) => $q->whereRaw('1 = 0'));
    }

    /** Motivo del semaforo: detalla entregables vencidos, asi que solo va completo a quien ve entregables. */
    private static function motivoVisible(?string $motivo, ?string $semaforo, User $usuario): ?string
    {
        if ($motivo === null || ($usuario->puede('entregables', 'ver') && self::perfil($usuario) !== 'contraparte')) {
            return $motivo;
        }

        return in_array($semaforo, ['rojo', 'ambar'], true) ? 'El proyecto presenta atraso respecto de lo planificado.' : null;
    }

    /** Alcance de entregables de la bandeja (EntregableController::alcance), solo tipo entregable y ciclo vigente. */
    public static function entregables(User $usuario, bool $soloOperativos = true): Builder
    {
        $consulta = Entregable::query()->where('tipo', 'entregable')
            ->whereIn('proyecto_id', self::proyectos($usuario)->when($soloOperativos, fn ($q) => $q->whereIn('estado', self::OPERATIVOS))->select('proyectos.id'))
            ->whereHas('fase', fn ($f) => $f->whereColumn('proyecto_fases.ciclo_actual', 'entregables.ciclo'));

        if (self::perfil($usuario) === 'consultor') {
            $consulta->whereHas('asignados', fn ($a) => $a->where('users.id', $usuario->id));
        }
        if (! $usuario->puede('entregables', 'ver') || self::perfil($usuario) === 'contraparte') {
            $consulta->whereRaw('1 = 0');
        }

        return $consulta;
    }

    /** Acuerdos de actas de los proyectos visibles (requiere permiso de actas). */
    public static function acuerdosBase(User $usuario): Builder
    {
        $consulta = ActaAcuerdo::query()
            ->whereHas('acta', fn ($a) => $a->whereIn('proyecto_id', self::proyectos($usuario)->select('proyectos.id')));
        if (! $usuario->puede('actas', 'ver') || self::perfil($usuario) === 'contraparte') {
            $consulta->whereRaw('1 = 0');
        }

        return $consulta;
    }

    public static function diasAviso(): int
    {
        return max(0, (int) Configuracion::valor('semaforo.ambar_dias', 5));
    }

    // ------------------------------------------------------------------
    // Resumen
    // ------------------------------------------------------------------

    public static function resumen(User $usuario): array
    {
        $perfil = self::perfil($usuario);
        $hoy = now()->startOfDay();
        $dias = self::diasAviso();

        // Conteos agregados en una sola consulta por grupo.
        $porEstado = self::proyectos($usuario)->selectRaw('estado, COUNT(*) as total')->groupBy('estado')->pluck('total', 'estado');
        $ejecucion = self::proyectos($usuario)->where('estado', 'en_ejecucion');
        $porSemaforo = (clone $ejecucion)->selectRaw('semaforo, COUNT(*) as total')->groupBy('semaforo')->pluck('total', 'semaforo');
        $promedios = (clone $ejecucion)->selectRaw('AVG(avance) as real_prom, AVG(avance_planificado) as plan_prom')->first();

        $rojos = (clone $ejecucion)->where('semaforo', 'rojo')->with('fases')->orderBy('avance')->limit(8)->get();

        $resumen = [
            'perfil' => $perfil,
            'fecha' => $hoy->format('Y-m-d'),
            'dias_aviso' => $dias,
            'proyectos' => [
                'total' => (int) $porEstado->sum(),
                'por_estado' => collect(Proyecto::ESTADOS)->map(fn ($nombre, $estado) => ['estado' => $estado, 'nombre' => $nombre, 'total' => (int) ($porEstado[$estado] ?? 0)])->values(),
                'por_semaforo' => ['verde' => (int) ($porSemaforo['verde'] ?? 0), 'ambar' => (int) ($porSemaforo['ambar'] ?? 0), 'rojo' => (int) ($porSemaforo['rojo'] ?? 0)],
                'avance_real' => $promedios?->real_prom !== null ? round((float) $promedios->real_prom, 1) : null,
                'avance_planificado' => $promedios?->plan_prom !== null ? round((float) $promedios->plan_prom, 1) : null,
                'en_rojo' => $rojos->map(fn (Proyecto $p) => [
                    ...self::proyectoCorto($p),
                    'motivo' => self::motivoVisible(AvanceProyecto::calcular($p)['motivo'], $p->semaforo, $usuario),
                ])->values(),
            ],
            'entregables' => null,
            'revision' => null,
            'actividades' => null,
            'acuerdos' => null,
        ];

        if ($usuario->puede('entregables', 'ver') && $perfil !== 'contraparte') {
            $pendientes = fn () => self::entregables($usuario)->whereIn('estado', ['pendiente', 'observado'])->whereNotNull('fecha_limite');
            $resumen['entregables'] = [
                'vencidos' => $pendientes()->whereDate('fecha_limite', '<', $hoy->toDateString())->count(),
                'por_vencer' => $pendientes()->whereDate('fecha_limite', '>=', $hoy->toDateString())
                    ->whereDate('fecha_limite', '<=', $hoy->copy()->addDays($dias)->toDateString())->count(),
                'lista' => self::listaEntregables($pendientes()->whereDate('fecha_limite', '<=', $hoy->copy()->addDays($dias)->toDateString()), 8),
            ];
            if (in_array($perfil, ['jefe', 'administrador'], true)) {
                $revision = self::revision($usuario, 8);
                $resumen['revision'] = ['total' => $revision['total'], 'lista' => $revision['lista']];
            }
        }

        $atrasadas = fn () => self::actividadesBase($usuario, null)->where('avance', '<', 100)->whereDate('fecha_fin', '<', $hoy->toDateString());
        $resumen['actividades'] = [
            'atrasadas' => $atrasadas()->count(),
            'lista' => self::formatoActividades($atrasadas()->orderBy('fecha_fin')->limit(8)->get()),
        ];

        if ($usuario->puede('actas', 'ver') && $perfil !== 'contraparte') {
            $abiertos = fn () => self::acuerdosOperativos($usuario)->where('cumplido', false);
            $resumen['acuerdos'] = [
                'pendientes' => $abiertos()->count(),
                'vencidos' => $abiertos()->whereNotNull('fecha_compromiso')->whereDate('fecha_compromiso', '<', $hoy->toDateString())->count(),
                'lista' => self::formatoAcuerdos($abiertos()->with(['acta.proyecto:id,codigo', 'responsable:id,nombres,apellidos'])
                    ->orderByRaw('CASE WHEN fecha_compromiso IS NULL THEN 1 ELSE 0 END')->orderBy('fecha_compromiso')->limit(8)->get()),
            ];
        }

        return $resumen;
    }

    // ------------------------------------------------------------------
    // Listas
    // ------------------------------------------------------------------

    /**
     * Entregables sin entregar (pendiente u observado) con fecha limite vencida o por vencer.
     * Sin "desde" incluye todo lo vencido; sin "hasta" llega a hoy + dias de aviso del semaforo.
     */
    public static function vencimientos(User $usuario, ?string $desde, ?string $hasta, ?int $proyectoId = null): array
    {
        $hoy = now()->startOfDay();
        $hasta ??= $hoy->copy()->addDays(self::diasAviso())->toDateString();
        $consulta = self::entregables($usuario)->whereIn('estado', ['pendiente', 'observado'])->whereNotNull('fecha_limite')
            ->when($desde, fn ($q) => $q->whereDate('fecha_limite', '>=', $desde))
            ->whereDate('fecha_limite', '<=', $hasta)
            ->when($proyectoId, fn ($q) => $q->where('proyecto_id', $proyectoId));

        return [
            'total' => (clone $consulta)->count(),
            'vencidos' => (clone $consulta)->whereDate('fecha_limite', '<', $hoy->toDateString())->count(),
            'lista' => self::listaEntregables($consulta, self::MAX_FILAS),
            'desde' => $desde,
            'hasta' => $hasta,
        ];
    }

    /** Entregables en revision, del que espera mas al mas reciente, con aviso de conflicto pendiente. */
    public static function revision(User $usuario, int $limite = self::MAX_FILAS): array
    {
        $consulta = self::entregables($usuario)->where('estado', 'revision');
        $filas = (clone $consulta)->with(['proyecto:id,codigo,titulo', 'asignados:id,nombres,apellidos'])
            ->withMax(['estados as revision_desde' => fn ($q) => $q->where('estado_nuevo', 'revision')], 'created_at')
            ->orderByRaw('COALESCE(revision_desde, entregables.updated_at)')->limit($limite)->get();

        // Declaraciones del jefe en esos proyectos (una consulta).
        $declaraciones = self::perfil($usuario) === 'jefe'
            ? ProyectoIntegrante::with('declaracion')->where('user_id', $usuario->id)->where('tipo', 'jefe')
                ->whereIn('proyecto_id', $filas->pluck('proyecto_id')->unique())->get()
                ->mapWithKeys(fn ($i) => [$i->proyecto_id => $i->declaracion?->estado()])
            : collect();
        $hoy = now();

        return [
            'total' => $consulta->count(),
            'lista' => $filas->map(function (Entregable $e) use ($declaraciones, $hoy) {
                $desde = $e->revision_desde ? Carbon::parse($e->revision_desde) : $e->updated_at;
                $declaracion = $declaraciones[$e->proyecto_id] ?? null;

                return [
                    ...self::formatoEntregable($e),
                    'asignados' => $e->asignados->map->nombre_completo->values(),
                    'en_revision_desde' => $desde?->format('Y-m-d H:i:s'),
                    'dias_espera' => $desde ? (int) $desde->copy()->startOfDay()->diffInDays($hoy->copy()->startOfDay()) : null,
                    'conflicto' => in_array($declaracion, ['pendiente', 'con_conflicto'], true) ? $declaracion : null,
                ];
            })->values(),
        ];
    }

    /**
     * Actividades del cronograma.
     *  - con proyecto: todas las del proyecto (sin completar primero);
     *  - con periodo: las sin completar que terminan en el periodo;
     *  - sin nada (o con $soloAtrasadas): las atrasadas.
     * El consultor, sin proyecto, ve las que tiene a su cargo (como su panel).
     */
    public static function cronograma(User $usuario, ?string $desde, ?string $hasta, ?int $proyectoId = null, bool $soloAtrasadas = false): array
    {
        $hoy = now()->startOfDay()->toDateString();
        $consulta = self::actividadesBase($usuario, $proyectoId);
        $modo = $soloAtrasadas ? 'atrasadas' : ($proyectoId && ! $desde && ! $hasta ? 'proyecto' : ($desde || $hasta ? 'periodo' : 'atrasadas'));

        match ($modo) {
            'proyecto' => $consulta->orderByRaw('CASE WHEN avance >= 100 THEN 1 ELSE 0 END')->orderBy('fecha_fin'),
            'periodo' => $consulta->where('avance', '<', 100)->when($desde, fn ($q) => $q->whereDate('fecha_fin', '>=', $desde))
                ->when($hasta, fn ($q) => $q->whereDate('fecha_fin', '<=', $hasta))->orderBy('fecha_fin'),
            default => $consulta->where('avance', '<', 100)->whereDate('fecha_fin', '<', $hoy)->orderBy('fecha_fin'),
        };

        return [
            'modo' => $modo,
            'total' => (clone $consulta)->count(),
            'atrasadas' => (clone $consulta)->where('avance', '<', 100)->whereDate('fecha_fin', '<', $hoy)->count(),
            'lista' => self::formatoActividades((clone $consulta)->limit(self::MAX_FILAS)->get()),
        ];
    }

    /**
     * Acuerdos de acta.
     *  - pendientes: sin cumplir (con periodo: de las actas de ese periodo);
     *  - ultima: los de la ultima acta registrada (de un proyecto o de todos);
     *  - proximos: compromisos sin cumplir desde hoy en adelante.
     */
    public static function acuerdos(User $usuario, string $modo, ?string $desde, ?string $hasta, ?int $proyectoId = null): array
    {
        $base = fn () => self::acuerdosOperativos($usuario, $modo === 'ultima')
            ->when($proyectoId, fn ($q) => $q->whereHas('acta', fn ($a) => $a->where('proyecto_id', $proyectoId)))
            ->with(['acta.proyecto:id,codigo', 'responsable:id,nombres,apellidos']);
        $acta = null;

        if ($modo === 'ultima') {
            $acta = Acta::whereIn('proyecto_id', self::proyectos($usuario)->select('proyectos.id'))
                ->when($proyectoId, fn ($q) => $q->where('proyecto_id', $proyectoId))
                ->when(! $usuario->puede('actas', 'ver') || self::perfil($usuario) === 'contraparte', fn ($q) => $q->whereRaw('1 = 0'))
                ->with('proyecto:id,codigo,titulo')->orderByDesc('fecha')->orderByDesc('id')->first();
            $consulta = $base()->where('acta_id', $acta?->id ?? 0)->orderBy('orden')->orderBy('id');
        } else {
            $consulta = $base()->where('cumplido', false);
            if ($modo === 'proximos') {
                $consulta->whereDate('fecha_compromiso', '>=', now()->toDateString())->orderBy('fecha_compromiso');
            } else {
                $consulta->when($desde || $hasta, fn ($q) => $q->whereHas('acta', fn ($a) => $a
                    ->when($desde, fn ($w) => $w->whereDate('fecha', '>=', $desde))->when($hasta, fn ($w) => $w->whereDate('fecha', '<=', $hasta))))
                    ->orderByRaw('CASE WHEN fecha_compromiso IS NULL THEN 1 ELSE 0 END')->orderBy('fecha_compromiso');
            }
        }

        return [
            'modo' => $modo,
            'total' => (clone $consulta)->count(),
            'acta' => $acta ? [
                'id' => $acta->id, 'codigo' => $acta->codigo, 'fecha' => $acta->fecha?->format('Y-m-d'),
                'proyecto_id' => $acta->proyecto_id, 'proyecto' => $acta->proyecto?->codigo,
            ] : null,
            'lista' => self::formatoAcuerdos((clone $consulta)->limit(self::MAX_FILAS)->get()),
        ];
    }

    /**
     * Constancias: verificacion por codigo (dato publico, igual que el portal) o las emitidas
     * en un periodo en los proyectos visibles. La contraparte no consulta constancias del
     * equipo (la ruta de constancias es no_contraparte), pero puede verificar un codigo.
     */
    public static function constancias(User $usuario, ?string $codigo, ?string $desde, ?string $hasta): array
    {
        $esContraparte = self::perfil($usuario) === 'contraparte';
        $visibles = self::proyectos($usuario)->select('proyectos.id');

        if ($codigo) {
            $c = Constancia::where('codigo', mb_strtoupper(trim($codigo)))->first();
            if (! $c) {
                return ['codigo' => mb_strtoupper(trim($codigo)), 'encontrada' => false, 'lista' => []];
            }
            $puedeVerProyecto = ! $esContraparte && $usuario->puede('proyectos', 'ver')
                && self::proyectos($usuario)->whereKey($c->proyecto_id)->exists();

            return [
                'codigo' => $c->codigo,
                'encontrada' => true,
                'constancia' => [...Constancias::publica($c), 'proyecto_id' => $puedeVerProyecto ? $c->proyecto_id : null],
                'lista' => [],
            ];
        }

        $consulta = Constancia::with(['proyecto:id,codigo,titulo', 'usuario:id,nombres,apellidos'])
            ->whereIn('proyecto_id', $visibles)
            ->when($esContraparte || ! $usuario->puede('proyectos', 'ver'), fn ($q) => $q->whereRaw('1 = 0'))
            ->when($desde, fn ($q) => $q->where('emitida_at', '>=', Carbon::parse($desde)->startOfDay()))
            ->when($hasta, fn ($q) => $q->where('emitida_at', '<=', Carbon::parse($hasta)->endOfDay()))
            ->orderByDesc('emitida_at');

        return [
            'total' => (clone $consulta)->count(),
            'lista' => (clone $consulta)->limit(self::MAX_FILAS)->get()->map(fn (Constancia $c) => [
                'id' => $c->id,
                'codigo' => $c->codigo,
                'estado' => $c->estado,
                'emitida_at' => $c->emitida_at?->format('Y-m-d'),
                'nota_final' => $c->nota_final,
                'proyecto_id' => $c->proyecto_id,
                'proyecto' => $c->proyecto?->codigo,
                'titulo' => $c->proyecto?->titulo,
                'integrante' => $c->usuario?->nombre_completo,
            ])->values(),
        ];
    }

    // ------------------------------------------------------------------
    // Ficha del proyecto
    // ------------------------------------------------------------------

    public static function contexto(Proyecto $proyecto, User $usuario): array
    {
        AccesoProyectos::verificar($proyecto, $usuario);
        $perfil = self::perfil($usuario);
        $contraparte = $perfil === 'contraparte';
        $proyecto->load(['fases.ciclos', 'tipoProyecto:id,nombre', 'entidad:id,razon_social,nombre_comercial', 'integrantes.usuario:id,nombres,apellidos']);
        $avance = AvanceProyecto::calcular($proyecto);
        $fase = $proyecto->faseActual();
        $hoy = now()->startOfDay();
        $verEntregables = $usuario->puede('entregables', 'ver') && ! $contraparte;
        $verActas = $usuario->puede('actas', 'ver') && ! $contraparte;

        $ficha = [
            'proyecto' => [
                ...self::proyectoCorto($proyecto),
                'tipo' => $proyecto->tipoProyecto?->nombre,
                'linea' => $proyecto->linea_investigacion,
                'fecha_inicio' => $proyecto->fecha_inicio?->format('Y-m-d'),
                'fecha_fin' => $proyecto->fecha_fin?->format('Y-m-d'),
                'avance' => $avance['real'],
                'avance_planificado' => $avance['planificado'],
                'semaforo' => $avance['semaforo'],
                'motivo_semaforo' => self::motivoVisible($avance['motivo'], $avance['semaforo'], $usuario),
                'nota_parcial' => $verEntregables ? Constancias::notaFinal($proyecto) : null,
            ],
            'fase_actual' => $fase ? [
                'id' => $fase->id, 'orden' => $fase->orden, 'nombre' => $fase->nombre, 'ciclo' => $fase->ciclo_actual,
                'estado' => $fase->estado, 'estado_nombre' => ProyectoFase::ESTADOS[$fase->estado] ?? $fase->estado,
                'fecha_fin' => $fase->fecha_fin?->format('Y-m-d'),
            ] : null,
            'fases_aprobadas' => $proyecto->fases->where('estado', 'aprobada')->map(fn (ProyectoFase $f) => [
                'orden' => $f->orden, 'nombre' => $f->nombre, 'peso' => $f->peso,
                'nota' => $verEntregables ? $f->ciclos->whereNull('reabierto_at')->sortByDesc('ciclo')->first()?->nota : null,
            ])->values(),
            'total_fases' => $proyecto->fases->count(),
            'entregables' => null,
            'vencimientos' => null,
            'actividades_atrasadas' => [],
            'ultima_acta' => null,
            'acuerdos_pendientes' => null,
            'indicadores' => null,
            'equipo' => self::equipo($proyecto),
            'constancia' => null,
        ];

        if ($verEntregables && $fase) {
            $propios = self::entregables($usuario, false)->where('proyecto_id', $proyecto->id);
            $porEstado = (clone $propios)->where('proyecto_fase_id', $fase->id)->selectRaw('estado, COUNT(*) as total')->groupBy('estado')->pluck('total', 'estado');
            $ficha['entregables'] = collect(Entregable::ESTADOS)->map(fn ($n, $e) => ['estado' => $e, 'nombre' => $n, 'total' => (int) ($porEstado[$e] ?? 0)])->values();
            $ficha['vencimientos'] = self::listaEntregables((clone $propios)->whereIn('estado', ['pendiente', 'observado'])->whereNotNull('fecha_limite')
                ->whereDate('fecha_limite', '<=', $hoy->copy()->addDays(self::diasAviso())->toDateString()), 8);
        }

        $ficha['actividades_atrasadas'] = self::formatoActividades(CronogramaActividad::with('proyecto:id,codigo,estado')
            ->where('proyecto_id', $proyecto->id)->where('avance', '<', 100)->whereDate('fecha_fin', '<', $hoy->toDateString())
            ->orderBy('fecha_fin')->limit(8)->get());

        if ($verActas) {
            $acta = $proyecto->actas()->orderByDesc('fecha')->orderByDesc('id')->first();
            $ficha['ultima_acta'] = $acta ? ['id' => $acta->id, 'codigo' => $acta->codigo, 'fecha' => $acta->fecha?->format('Y-m-d'),
                'tipo' => Acta::TIPOS[$acta->tipo] ?? $acta->tipo] : null;
            $ficha['acuerdos_pendientes'] = self::formatoAcuerdos(ActaAcuerdo::with(['acta.proyecto:id,codigo', 'responsable:id,nombres,apellidos'])
                ->whereHas('acta', fn ($a) => $a->where('proyecto_id', $proyecto->id))->where('cumplido', false)
                ->orderByRaw('CASE WHEN fecha_compromiso IS NULL THEN 1 ELSE 0 END')->orderBy('fecha_compromiso')->limit(8)->get());
        }

        if (! $contraparte) {
            $ficha['indicadores'] = Indicador::with('ultimaMedicion')->where('proyecto_id', $proyecto->id)->orderBy('orden')->orderBy('id')->get()
                ->map(fn (Indicador $i) => [
                    'id' => $i->id, 'nombre' => $i->nombre, 'unidad' => $i->unidad, 'meta' => $i->meta, 'linea_base' => $i->linea_base,
                    'ultimo_valor' => $i->ultimaMedicion?->valor, 'fecha' => $i->ultimaMedicion?->fecha?->format('Y-m-d'),
                    'cumplimiento' => $i->cumplimiento($i->ultimaMedicion?->valor),
                ])->values();
            $c = $proyecto->constancias()->whereNull('user_id')->where('estado', 'vigente')->orderByDesc('id')->first();
            $ficha['constancia'] = $c ? ['codigo' => $c->codigo, 'emitida_at' => $c->emitida_at?->format('Y-m-d'), 'nota_final' => $c->nota_final] : null;
        }

        return $ficha;
    }

    // ------------------------------------------------------------------
    // Indice de busqueda y personas
    // ------------------------------------------------------------------

    /** Indice liviano para la busqueda local del cliente. */
    public static function indice(User $usuario): array
    {
        $proyectos = self::proyectos($usuario)
            ->with(['entidad:id,razon_social,nombre_comercial', 'integrantes' => fn ($q) => $q->where('cargo', 'jefe_principal')->with('usuario:id,nombres,apellidos')])
            ->orderByDesc('id')->get(['id', 'codigo', 'titulo', 'linea_investigacion', 'entidad_id', 'estado']);

        return [
            'generado_at' => now()->format('Y-m-d H:i:s'),
            // Prefijos configurables de los codigos (PIA-AAAA-0000 y CST-AAAA-0000 por defecto).
            'prefijos' => [
                'proyecto' => (string) Configuracion::valor('proyectos.prefijo_codigo', 'PIA'),
                'constancia' => (string) Configuracion::valor('constancias.prefijo_codigo', 'CST'),
            ],
            'dias_aviso' => self::diasAviso(),
            'proyectos' => $proyectos->map(fn (Proyecto $p) => [
                'id' => $p->id,
                'codigo' => $p->codigo,
                'titulo' => $p->titulo,
                'linea' => $p->linea_investigacion,
                'entidad' => $p->entidad?->razon_social,
                'sigla' => $p->entidad?->nombre_comercial,
                'estado' => $p->estado,
                'estado_nombre' => Proyecto::ESTADOS[$p->estado] ?? $p->estado,
                'jefe' => $p->integrantes->first()?->usuario?->nombre_completo,
            ])->values(),
            'entidades' => self::entidadesVisibles($usuario)->orderBy('razon_social')->get(['id', 'razon_social', 'nombre_comercial', 'ruc'])
                ->map(fn (Entidad $e) => ['id' => $e->id, 'nombre' => $e->razon_social, 'sigla' => $e->nombre_comercial, 'ruc' => $e->ruc])->values(),
            'usuarios' => self::usuariosVisibles($usuario)->orderBy('nombres')->orderBy('apellidos')->get(['id', 'nombres', 'apellidos', 'es_superadmin'])
                ->map(fn (User $u) => ['id' => $u->id, 'nombre' => $u->nombre_completo])->values(),
        ];
    }

    /** Con permiso de Entidades, todas; si no, las de sus proyectos visibles. */
    public static function entidadesVisibles(User $usuario): Builder
    {
        return $usuario->puede('entidades', 'ver')
            ? Entidad::query()
            : Entidad::whereIn('id', self::proyectos($usuario)->select('entidad_id'));
    }

    /**
     * Con permiso de Usuarios, todos (el superadministrador solo para otro superadministrador);
     * si no, los integrantes de sus proyectos visibles. La contraparte no ve al equipo.
     */
    public static function usuariosVisibles(User $usuario): Builder
    {
        if ($usuario->puede('usuarios', 'ver')) {
            return User::visiblesPara($usuario);
        }
        if (self::perfil($usuario) === 'contraparte') {
            return User::whereRaw('1 = 0');
        }

        return User::visiblesPara($usuario)->whereIn('id', ProyectoIntegrante::whereIn('proyecto_id', self::proyectos($usuario)->select('proyectos.id'))->select('user_id'));
    }

    /** "En que proyectos esta X": datos de la persona y sus proyectos visibles. */
    public static function usuario(User $visto, User $usuario): array
    {
        if (! self::usuariosVisibles($usuario)->whereKey($visto->id)->exists()) {
            abort(404, 'La persona no existe o no está en sus proyectos.');
        }
        $integraciones = ProyectoIntegrante::with('proyecto:id,codigo,titulo,estado,semaforo,avance')
            ->where('user_id', $visto->id)->whereIn('proyecto_id', self::proyectos($usuario)->select('proyectos.id'))->get();
        // Datos de contacto: con permiso de Usuarios, o si comparten proyecto (igual que la pestaña Equipo).
        $contacto = $usuario->puede('usuarios', 'ver') || ($integraciones->isNotEmpty() && self::perfil($usuario) !== 'contraparte');
        $visto->loadMissing('roles');

        return [
            'tipo' => 'usuario',
            'id' => $visto->id,
            'nombre' => $visto->nombre_completo,
            'roles' => $visto->roles->map(fn ($r) => $r->nombre_visible)->values(),
            'email' => $contacto ? $visto->email : null,
            'celular' => $usuario->puede('usuarios', 'ver') ? $visto->celular : null,
            'datos_ocultos' => ! $contacto,
            'proyectos' => $integraciones->filter(fn ($i) => $i->proyecto)->map(fn (ProyectoIntegrante $i) => [
                'id' => $i->proyecto_id, 'codigo' => $i->proyecto->codigo, 'titulo' => $i->proyecto->titulo,
                'estado' => $i->proyecto->estado, 'estado_nombre' => Proyecto::ESTADOS[$i->proyecto->estado] ?? $i->proyecto->estado,
                'semaforo' => $i->proyecto->semaforo, 'avance' => $i->proyecto->avance,
                'cargo' => ProyectoIntegrante::nombreCargo($i->cargo),
            ])->values(),
        ];
    }

    /** "Contacto de la entidad X": datos, contactos y proyectos visibles. */
    public static function entidad(Entidad $entidad, User $usuario): array
    {
        if (! self::entidadesVisibles($usuario)->whereKey($entidad->id)->exists()) {
            abort(404, 'La entidad no existe o no está relacionada con sus proyectos.');
        }
        $proyectos = self::proyectos($usuario)->where('entidad_id', $entidad->id)->orderByDesc('id')->get(['id', 'codigo', 'titulo', 'estado', 'semaforo', 'avance']);
        // Contactos: con permiso de Entidades o si ve un proyecto de la entidad (igual que la ficha del proyecto).
        $verContactos = $usuario->puede('entidades', 'ver') || $proyectos->isNotEmpty();

        return [
            'tipo' => 'entidad',
            'id' => $entidad->id,
            'nombre' => $entidad->razon_social,
            'sigla' => $entidad->nombre_comercial,
            'ruc' => $entidad->ruc,
            'email' => $usuario->puede('entidades', 'ver') ? $entidad->email : null,
            'telefono' => $usuario->puede('entidades', 'ver') ? $entidad->telefono : null,
            'datos_ocultos' => ! $verContactos,
            'contactos' => $verContactos ? $entidad->contactos()->orderByDesc('es_principal')->orderBy('nombres')->get()
                ->map(fn ($c) => ['nombre' => $c->nombres, 'cargo' => $c->cargo, 'email' => $c->email, 'celular' => $c->celular, 'es_principal' => (bool) $c->es_principal])->values() : [],
            'proyectos' => $proyectos->map(fn (Proyecto $p) => [
                'id' => $p->id, 'codigo' => $p->codigo, 'titulo' => $p->titulo, 'estado' => $p->estado,
                'estado_nombre' => Proyecto::ESTADOS[$p->estado] ?? $p->estado, 'semaforo' => $p->semaforo, 'avance' => $p->avance,
            ])->values(),
        ];
    }

    // ------------------------------------------------------------------
    // Memoria del buscador
    // ------------------------------------------------------------------

    /** Alias globales, pero solo los que apuntan a registros que la persona puede ver (filtrado en el servidor). */
    public static function alias(User $usuario): array
    {
        return AsistenteAlias::query()
            ->where(function ($q) use ($usuario) {
                $q->where(fn ($w) => $w->where('aliasable_type', 'proyecto')->whereIn('aliasable_id', self::proyectos($usuario)->select('proyectos.id')))
                    ->orWhere(fn ($w) => $w->where('aliasable_type', 'entidad')->whereIn('aliasable_id', self::entidadesVisibles($usuario)->select('entidades.id')))
                    ->orWhere(fn ($w) => $w->where('aliasable_type', 'usuario')->whereIn('aliasable_id', self::usuariosVisibles($usuario)->select('users.id')));
            })
            ->orderByDesc('usos')->limit(2000)->get(['termino', 'aliasable_type', 'aliasable_id', 'usos'])
            ->map(fn ($a) => ['termino' => $a->termino, 'tipo' => $a->aliasable_type, 'id' => $a->aliasable_id, 'usos' => $a->usos])->values()->all();
    }

    /** Registra (o suma un uso a) un alias. Solo hacia registros que la persona puede ver. */
    public static function aprender(User $usuario, string $termino, string $tipo, int $id): AsistenteAlias
    {
        $visible = match ($tipo) {
            'proyecto' => self::proyectos($usuario)->whereKey($id)->exists(),
            'entidad' => self::entidadesVisibles($usuario)->whereKey($id)->exists(),
            'usuario' => self::usuariosVisibles($usuario)->whereKey($id)->exists(),
            default => false,
        };
        if (! $visible) {
            abort(404, 'El registro elegido no existe o no está a su alcance.');
        }
        $normal = mb_substr(AsistenteAlias::normalizar($termino), 0, 120);
        if (mb_strlen($normal) < 2) {
            abort(422, 'El término de búsqueda es demasiado corto para recordarlo.');
        }

        // Atomico frente al indice unico: dos clics a la vez no dan error de clave duplicada.
        $clave = ['termino' => $normal, 'aliasable_type' => $tipo, 'aliasable_id' => $id];
        $insertado = AsistenteAlias::query()->insertOrIgnore([...$clave, 'usos' => 1, 'created_by' => $usuario->id, 'created_at' => now(), 'updated_at' => now()]);
        if (! $insertado) {
            AsistenteAlias::where($clave)->increment('usos');
        }

        return AsistenteAlias::where($clave)->firstOrFail();
    }

    // ------------------------------------------------------------------
    // Formatos
    // ------------------------------------------------------------------

    /** Actividades de proyectos visibles en ejecucion (o de un proyecto visible en cualquier estado). */
    private static function actividadesBase(User $usuario, ?int $proyectoId): Builder
    {
        $proyectos = self::proyectos($usuario)->when(! $proyectoId, fn ($q) => $q->whereIn('estado', self::OPERATIVOS))->select('proyectos.id');

        return CronogramaActividad::with(['proyecto:id,codigo,estado', 'responsable:id,nombres,apellidos'])
            ->whereIn('proyecto_id', $proyectos)
            ->when($proyectoId, fn ($q) => $q->where('proyecto_id', $proyectoId))
            ->when(! $proyectoId && self::perfil($usuario) === 'consultor', fn ($q) => $q->where('responsable_id', $usuario->id));
    }

    /** Acuerdos de proyectos en ejecucion (o de cualquier estado para "la ultima reunion"). */
    private static function acuerdosOperativos(User $usuario, bool $todos = false): Builder
    {
        return self::acuerdosBase($usuario)->when(! $todos, fn ($q) => $q->whereHas('acta.proyecto', fn ($p) => $p->whereIn('estado', self::OPERATIVOS)));
    }

    private static function listaEntregables(Builder $consulta, int $limite): Collection
    {
        return (clone $consulta)->with(['proyecto:id,codigo,titulo', 'fase:id,orden,nombre'])
            ->orderByRaw('CASE WHEN entregables.fecha_limite IS NULL THEN 1 ELSE 0 END')->orderBy('fecha_limite')->orderBy('id')
            ->limit($limite)->get()->map(fn (Entregable $e) => self::formatoEntregable($e))->values();
    }

    private static function formatoEntregable(Entregable $e): array
    {
        $hoy = now()->startOfDay();

        return [
            'id' => $e->id,
            'titulo' => $e->titulo,
            'estado' => $e->estado,
            'estado_nombre' => Entregable::ESTADOS[$e->estado] ?? $e->estado,
            'obligatorio' => $e->obligatorio,
            'fecha_limite' => $e->fecha_limite?->format('Y-m-d'),
            'dias_restantes' => $e->fecha_limite ? (int) $hoy->diffInDays($e->fecha_limite, false) : null,
            'proyecto_id' => $e->proyecto_id,
            'proyecto' => $e->proyecto?->codigo,
            'fase' => $e->relationLoaded('fase') && $e->fase ? $e->fase->orden.'. '.$e->fase->nombre : null,
        ];
    }

    private static function formatoActividades(Collection $actividades): Collection
    {
        $dias = self::diasAviso();

        return $actividades->map(fn (CronogramaActividad $a) => [
            'id' => $a->id,
            'nombre' => $a->nombre,
            'es_hito' => $a->es_hito,
            'proyecto_id' => $a->proyecto_id,
            'proyecto' => $a->proyecto?->codigo,
            'responsable' => $a->relationLoaded('responsable') ? $a->responsable?->nombre_completo : null,
            'fecha_inicio' => $a->fecha_inicio?->format('Y-m-d'),
            'fecha_fin' => $a->fecha_fin?->format('Y-m-d'),
            'avance' => $a->avance,
            'estado' => $a->estado($dias),
            'estado_nombre' => CronogramaActividad::ESTADOS[$a->estado($dias)],
        ])->values();
    }

    private static function formatoAcuerdos(Collection $acuerdos): Collection
    {
        $hoy = now()->startOfDay();

        return $acuerdos->map(fn (ActaAcuerdo $a) => [
            'id' => $a->id,
            'descripcion' => $a->descripcion,
            'responsable' => $a->responsable?->nombre_completo ?? $a->responsable_nombre,
            'fecha_compromiso' => $a->fecha_compromiso?->format('Y-m-d'),
            'vencido' => ! $a->cumplido && $a->fecha_compromiso && $a->fecha_compromiso->lt($hoy),
            'cumplido' => $a->cumplido,
            'acta_id' => $a->acta_id,
            'acta' => $a->acta?->codigo,
            'acta_fecha' => $a->acta?->fecha?->format('Y-m-d'),
            'proyecto_id' => $a->acta?->proyecto_id,
            'proyecto' => $a->acta?->proyecto?->codigo,
        ])->values();
    }

    private static function proyectoCorto(Proyecto $p): array
    {
        $fase = $p->relationLoaded('fases') ? $p->faseActual() : null;

        return [
            'id' => $p->id,
            'codigo' => $p->codigo,
            'titulo' => $p->titulo,
            'estado' => $p->estado,
            'estado_nombre' => Proyecto::ESTADOS[$p->estado] ?? $p->estado,
            'semaforo' => $p->semaforo,
            'avance' => $p->avance,
            'avance_planificado' => $p->avance_planificado,
            'fase' => $fase ? $fase->orden.'. '.$fase->nombre : null,
            'entidad' => $p->relationLoaded('entidad') ? $p->entidad?->razon_social : null,
        ];
    }

    /** Jefe principal, co-jefes y consultores (sin correos: la ficha completa ya los muestra). */
    private static function equipo(Proyecto $p): array
    {
        $orden = array_keys(ProyectoIntegrante::CARGOS);

        return $p->integrantes->sortBy(fn ($i) => array_search($i->cargo, $orden, true))->map(fn (ProyectoIntegrante $i) => [
            'user_id' => $i->user_id,
            'nombre' => $i->usuario?->nombre_completo,
            'tipo' => $i->tipo,
            'cargo' => $i->cargo,
            'cargo_nombre' => ProyectoIntegrante::nombreCargo($i->cargo),
        ])->values()->all();
    }
}
