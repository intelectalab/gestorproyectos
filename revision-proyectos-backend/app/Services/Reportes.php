<?php

namespace App\Services;

use App\Models\Conformidad;
use App\Models\CronogramaActividad;
use App\Models\CronogramaReprogramacion;
use App\Models\Entregable;
use App\Models\Indicador;
use App\Models\InformeHito;
use App\Models\Proyecto;
use App\Models\ProyectoFase;
use App\Models\ProyectoIntegrante;
use App\Models\Resultado;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Reportes predefinidos. Cada uno devuelve:
 *   ['titulo' => ..., 'columnas' => [[clave, nombre, tipo]], 'filas' => [[clave => valor]]]
 * tipo: texto | numero | porcentaje | fecha. Respetan el alcance de la persona
 * (el jefe solo ve sus proyectos).
 */
class Reportes
{
    public const TIPOS = [
        'general' => 'Reporte general de proyectos',
        'por_jefe' => 'Proyectos por :jefe',
        'por_consultor' => 'Proyectos por :consultor',
        'entregables_vencidos' => 'Entregables vencidos',
        'calificaciones' => 'Calificaciones',
        'cronograma' => 'Cumplimiento de cronograma',
        'indicadores' => 'Indicadores',
        'resultados' => 'Resultados por proyecto',
        'hitos' => 'Cumplimiento de hitos',
        'conformidades' => 'Conformidades pendientes',
    ];

    /** Limite de filas por reporte (para que el PDF y la pantalla sigan siendo usables). */
    public const MAX_FILAS = 5000;

    public static function nombre(string $tipo): string
    {
        return strtr(self::TIPOS[$tipo] ?? $tipo, [
            ':jefe' => mb_strtolower(etiqueta('rol.jefe')),
            ':consultor' => mb_strtolower(etiqueta('rol.consultor')),
        ]);
    }

    public static function generar(string $tipo, array $filtros, User $usuario): array
    {
        $proyectos = self::proyectos($filtros, $usuario);
        $reporte = match ($tipo) {
            'general' => self::general($proyectos),
            'por_jefe' => self::porPersona($proyectos, 'jefe'),
            'por_consultor' => self::porPersona($proyectos, 'consultor'),
            'entregables_vencidos' => self::vencidos($proyectos),
            'calificaciones' => self::calificaciones($proyectos),
            'cronograma' => self::cronograma($proyectos),
            'indicadores' => self::indicadores($proyectos),
            'resultados' => self::resultados($proyectos),
            'hitos' => self::hitos($proyectos),
            'conformidades' => self::conformidades($proyectos),
        };
        $reporte['titulo'] = self::nombre($tipo);

        // Columnas elegidas por la persona (si no elige, van todas).
        if (! empty($filtros['columnas'])) {
            $reporte['columnas'] = array_values(array_filter($reporte['columnas'], fn ($c) => in_array($c[0], $filtros['columnas'], true)));
        }
        $reporte['total'] = count($reporte['filas']);
        $reporte['recortado'] = $reporte['total'] > self::MAX_FILAS;
        $reporte['filas'] = array_slice($reporte['filas'], 0, self::MAX_FILAS);

        return $reporte;
    }

    /** Texto con los filtros aplicados (para el PDF y el Excel). */
    public static function describirFiltros(array $f): string
    {
        $partes = [];
        if (! empty($f['desde']) || ! empty($f['hasta'])) {
            $partes[] = 'Periodo: '.(! empty($f['desde']) ? Carbon::parse($f['desde'])->format('d/m/Y') : 'inicio').' al '.(! empty($f['hasta']) ? Carbon::parse($f['hasta'])->format('d/m/Y') : 'hoy');
        }
        if (! empty($f['estado'])) {
            $partes[] = 'Estado: '.(Proyecto::ESTADOS[$f['estado']] ?? $f['estado']);
        }
        if (! empty($f['q'])) {
            $partes[] = 'Búsqueda: "'.$f['q'].'"';
        }
        if (! empty($f['jefe_id'])) {
            $partes[] = etiqueta('rol.jefe').': '.User::withTrashed()->find($f['jefe_id'])?->nombre_completo;
        }
        if (! empty($f['consultor_id'])) {
            $partes[] = etiqueta('rol.consultor').': '.User::withTrashed()->find($f['consultor_id'])?->nombre_completo;
        }

        return $partes ? implode(' · ', $partes) : 'Sin filtros';
    }

    // ------------------------------------------------------------------

    private static function proyectos(array $f, User $usuario): Collection
    {
        $consulta = Proyecto::with(['entidad:id,razon_social', 'contactoPrincipal:id,nombres', 'categoria:id,nombre', 'fases.ciclos', 'integrantes.usuario:id,nombres,apellidos'])
            ->when(! empty($f['q']), function (Builder $q) use ($f) {
                $texto = '%'.trim($f['q']).'%';
                $q->where(fn ($w) => $w->where('codigo', 'like', $texto)->orWhere('titulo', 'like', $texto)
                    ->orWhereHas('entidad', fn ($e) => $e->where('razon_social', 'like', $texto)));
            })
            ->when(! empty($f['estado']), fn ($q) => $q->where('estado', $f['estado']))
            ->when(! empty($f['categoria_id']), fn ($q) => $q->where('categoria_id', $f['categoria_id']))
            ->when(! empty($f['jefe_id']), fn ($q) => $q->whereHas('integrantes', fn ($i) => $i->where('user_id', $f['jefe_id'])->where('tipo', 'jefe')))
            ->when(! empty($f['consultor_id']), fn ($q) => $q->whereHas('integrantes', fn ($i) => $i->where('user_id', $f['consultor_id'])->where('tipo', 'consultor')))
            // Proyectos cuyo periodo se cruza con el rango pedido.
            ->when(! empty($f['desde']), fn ($q) => $q->where(fn ($w) => $w->whereNull('fecha_fin')->orWhereDate('fecha_fin', '>=', $f['desde'])))
            ->when(! empty($f['hasta']), fn ($q) => $q->where(fn ($w) => $w->whereNull('fecha_inicio')->orWhereDate('fecha_inicio', '<=', $f['hasta'])))
            ->orderBy('codigo');

        return AccesoProyectos::filtrar($consulta, $usuario)->get();
    }

    private static function nombres(Proyecto $p, string $tipo): string
    {
        return $p->integrantes->where('tipo', $tipo)->sortBy(fn ($i) => str_ends_with($i->cargo, 'principal') ? 0 : 1)
            ->map(fn ($i) => $i->usuario?->nombre_completo)->filter()->implode(', ');
    }

    private static function general(Collection $proyectos): array
    {
        return [
            'columnas' => [
                ['codigo', 'Código', 'texto'], ['titulo', 'Proyecto', 'texto'], ['entidad', etiqueta('termino.entidad'), 'texto'],
                ['contacto', 'Contacto', 'texto'], ['categoria', 'Categoría', 'texto'], ['jefe', etiqueta('cargo.jefe_principal'), 'texto'],
                ['consultores', etiqueta('rol.consultor', 'plural'), 'texto'], ['fase', 'Fase actual', 'texto'], ['avance', 'Avance', 'porcentaje'],
                ['semaforo', etiqueta('termino.semaforo'), 'texto'], ['estado', 'Estado', 'texto'], ['inicio', 'Inicio', 'fecha'],
                ['fin', 'Fin', 'fecha'], ['nota', 'Nota final', 'numero'],
            ],
            'filas' => $proyectos->map(function (Proyecto $p) {
                $fase = $p->faseActual();

                return [
                    'codigo' => $p->codigo, 'titulo' => $p->titulo, 'entidad' => $p->entidad?->razon_social,
                    'contacto' => $p->contactoPrincipal?->nombres, 'categoria' => $p->categoria?->nombre,
                    'jefe' => $p->integrantes->firstWhere('cargo', 'jefe_principal')?->usuario?->nombre_completo,
                    'consultores' => self::nombres($p, 'consultor'),
                    'fase' => $p->estado === 'culminado' ? 'Culminado' : ($fase ? $fase->orden.'. '.$fase->nombre : null),
                    'avance' => round((float) $p->avance, 1), 'semaforo' => self::semaforo($p->semaforo),
                    'estado' => Proyecto::ESTADOS[$p->estado] ?? $p->estado,
                    'inicio' => $p->fecha_inicio?->format('Y-m-d'), 'fin' => $p->fecha_fin?->format('Y-m-d'),
                    'nota' => Constancias::notaFinal($p),
                ];
            })->values()->all(),
        ];
    }

    private static function porPersona(Collection $proyectos, string $tipo): array
    {
        $ids = $proyectos->pluck('id');
        $hoy = now()->toDateString();
        $integrantes = ProyectoIntegrante::with('usuario:id,nombres,apellidos')->whereIn('proyecto_id', $ids)->where('tipo', $tipo)->get()->groupBy('user_id');

        $filas = $integrantes->map(function ($grupo, $userId) use ($proyectos, $tipo, $hoy) {
            $suyos = $proyectos->whereIn('id', $grupo->pluck('proyecto_id'));
            $ent = Entregable::whereIn('proyecto_id', $suyos->pluck('id'))->where('tipo', 'entregable')
                ->whereHas('fase', fn ($f) => $f->whereColumn('proyecto_fases.ciclo_actual', 'entregables.ciclo'))
                ->when($tipo === 'consultor', fn ($q) => $q->whereHas('asignados', fn ($a) => $a->where('users.id', $userId)));

            $fila = [
                'persona' => $grupo->first()->usuario?->nombre_completo,
                'proyectos' => $suyos->count(),
                'en_ejecucion' => $suyos->where('estado', 'en_ejecucion')->count(),
                'culminados' => $suyos->where('estado', 'culminado')->count(),
                'rojo' => $suyos->where('estado', 'en_ejecucion')->where('semaforo', 'rojo')->count(),
                'avance' => $suyos->count() ? round($suyos->avg('avance'), 1) : null,
                'vencidos' => (clone $ent)->where('estado', '!=', 'completado')->whereDate('fecha_limite', '<', $hoy)->count(),
            ];
            if ($tipo === 'jefe') {
                $fila['por_revisar'] = (clone $ent)->where('estado', 'revision')->count();
            } else {
                $fila['asignados'] = (clone $ent)->count();
                $fila['completados'] = (clone $ent)->where('estado', 'completado')->count();
                $fila['nota'] = ($n = (clone $ent)->whereNotNull('nota')->avg('nota')) !== null ? round((float) $n, 2) : null;
            }

            return $fila;
        })->sortBy('persona')->values()->all();

        $columnas = [
            ['persona', $tipo === 'jefe' ? etiqueta('rol.jefe') : etiqueta('rol.consultor'), 'texto'], ['proyectos', 'Proyectos', 'numero'],
            ['en_ejecucion', 'En ejecución', 'numero'], ['culminados', 'Culminados', 'numero'], ['rojo', 'En rojo', 'numero'],
            ['avance', 'Avance promedio', 'porcentaje'],
        ];
        $columnas = $tipo === 'jefe'
            ? [...$columnas, ['por_revisar', 'Por revisar', 'numero'], ['vencidos', 'Entregables vencidos', 'numero']]
            : [...$columnas, ['asignados', 'Entregables asignados', 'numero'], ['completados', 'Completados', 'numero'], ['vencidos', 'Vencidos', 'numero'], ['nota', 'Nota promedio', 'numero']];

        return ['columnas' => $columnas, 'filas' => $filas];
    }

    private static function vencidos(Collection $proyectos): array
    {
        $hoy = now()->startOfDay();
        $filas = Entregable::with(['proyecto.integrantes.usuario:id,nombres,apellidos', 'fase:id,orden,nombre', 'asignados:id,nombres,apellidos'])
            ->whereIn('proyecto_id', $proyectos->pluck('id'))->where('tipo', 'entregable')->where('estado', '!=', 'completado')
            ->whereHas('fase', fn ($f) => $f->whereColumn('proyecto_fases.ciclo_actual', 'entregables.ciclo'))
            ->whereDate('fecha_limite', '<', $hoy->toDateString())->orderBy('fecha_limite')->get()
            ->map(fn ($e) => [
                'codigo' => $e->proyecto?->codigo, 'fase' => $e->fase ? $e->fase->orden.'. '.$e->fase->nombre : null,
                'entregable' => $e->titulo, 'obligatorio' => $e->obligatorio ? 'Sí' : 'No',
                'responsables' => $e->asignados->map->nombre_completo->implode(', '),
                'jefe' => $e->proyecto?->integrantes->firstWhere('cargo', 'jefe_principal')?->usuario?->nombre_completo,
                'limite' => $e->fecha_limite->format('Y-m-d'), 'atraso' => (int) $e->fecha_limite->diffInDays($hoy),
                'estado' => Entregable::ESTADOS[$e->estado],
            ])->values()->all();

        return [
            'columnas' => [
                ['codigo', 'Código', 'texto'], ['fase', 'Fase', 'texto'], ['entregable', etiqueta('termino.entregable'), 'texto'],
                ['obligatorio', 'Obligatorio', 'texto'], ['responsables', 'Responsables', 'texto'], ['jefe', etiqueta('cargo.jefe_principal'), 'texto'],
                ['limite', 'Fecha límite', 'fecha'], ['atraso', 'Días de atraso', 'numero'], ['estado', 'Estado', 'texto'],
            ],
            'filas' => $filas,
        ];
    }

    private static function calificaciones(Collection $proyectos): array
    {
        $fases = $proyectos->flatMap->fases->sortBy('orden')->unique('orden')->values();
        $columnas = [['codigo', 'Código', 'texto'], ['titulo', 'Proyecto', 'texto']];
        foreach ($fases as $f) {
            $columnas[] = ['fase_'.$f->orden, $f->orden.'. '.$f->nombre, 'numero'];
        }
        $columnas[] = ['nota', 'Nota final', 'numero'];
        $columnas[] = ['estado', 'Estado', 'texto'];
        $columnas[] = ['constancia', 'Constancia', 'texto'];

        $filas = $proyectos->map(function (Proyecto $p) {
            $fila = ['codigo' => $p->codigo, 'titulo' => $p->titulo];
            foreach ($p->fases as $f) {
                $ciclo = $f->estado === 'aprobada' ? $f->ciclos->whereNull('reabierto_at')->sortByDesc('ciclo')->first() : null;
                $fila['fase_'.$f->orden] = $ciclo?->nota;
            }
            $fila['nota'] = Constancias::notaFinal($p);
            $fila['estado'] = Proyecto::ESTADOS[$p->estado] ?? $p->estado;
            $fila['constancia'] = $p->constancias()->whereNull('user_id')->where('estado', 'vigente')->value('codigo');

            return $fila;
        })->values()->all();

        return ['columnas' => $columnas, 'filas' => $filas];
    }

    private static function cronograma(Collection $proyectos): array
    {
        $hoy = now()->startOfDay();
        $filas = $proyectos->map(function (Proyecto $p) use ($hoy) {
            $acts = CronogramaActividad::where('proyecto_id', $p->id)->get();
            $conBase = $acts->filter(fn ($a) => $a->base_fin);
            $total = $acts->count();

            return [
                'codigo' => $p->codigo, 'titulo' => $p->titulo,
                'actividades' => $total,
                'completadas' => $acts->where('avance', '>=', 100)->count(),
                'atrasadas' => $acts->filter(fn ($a) => $a->avance < 100 && $a->fecha_fin->lt($hoy))->count(),
                'cumplimiento' => $total ? round($acts->where('avance', '>=', 100)->count() / $total * 100, 1) : null,
                'avance' => $total ? round($acts->avg('avance'), 1) : null,
                'linea_base' => $p->linea_base_at?->format('Y-m-d'),
                'desvio' => $conBase->count() ? round($conBase->avg(fn ($a) => (int) $a->base_fin->diffInDays($a->fecha_fin, false)), 1) : null,
                'reprogramaciones' => CronogramaReprogramacion::whereIn('actividad_id', $acts->pluck('id'))->where('estado', 'aprobada')->count(),
            ];
        })->values()->all();

        return [
            'columnas' => [
                ['codigo', 'Código', 'texto'], ['titulo', 'Proyecto', 'texto'], ['actividades', 'Actividades', 'numero'],
                ['completadas', 'Completadas', 'numero'], ['atrasadas', 'Atrasadas', 'numero'], ['cumplimiento', '% completadas', 'porcentaje'],
                ['avance', 'Avance promedio', 'porcentaje'], ['linea_base', 'Línea base', 'fecha'],
                ['desvio', 'Desvío promedio (días)', 'numero'], ['reprogramaciones', 'Reprogramaciones aprobadas', 'numero'],
            ],
            'filas' => $filas,
        ];
    }

    private static function indicadores(Collection $proyectos): array
    {
        $filas = Indicador::with(['proyecto:id,codigo', 'ultimaMedicion'])->whereIn('proyecto_id', $proyectos->pluck('id'))
            ->orderBy('proyecto_id')->orderBy('orden')->get()
            ->map(fn (Indicador $i) => [
                'codigo' => $i->proyecto?->codigo, 'indicador' => $i->nombre, 'unidad' => $i->unidad,
                'linea_base' => $i->linea_base, 'meta' => $i->meta, 'fecha_meta' => $i->fecha_meta?->format('Y-m-d'),
                'valor' => $i->ultimaMedicion?->valor, 'fecha' => $i->ultimaMedicion?->fecha?->format('Y-m-d'),
                'cumplimiento' => $i->cumplimiento($i->ultimaMedicion?->valor), 'verificacion' => $i->medio_verificacion,
            ])->values()->all();

        return [
            'columnas' => [
                ['codigo', 'Código', 'texto'], ['indicador', etiqueta('termino.indicador'), 'texto'], ['unidad', 'Unidad', 'texto'],
                ['linea_base', 'Línea base', 'numero'], ['meta', 'Meta', 'numero'], ['fecha_meta', 'Fecha meta', 'fecha'],
                ['valor', 'Último valor', 'numero'], ['fecha', 'Fecha del valor', 'fecha'], ['cumplimiento', 'Cumplimiento', 'porcentaje'],
                ['verificacion', 'Medio de verificación', 'texto'],
            ],
            'filas' => $filas,
        ];
    }

    private static function resultados(Collection $proyectos): array
    {
        $filas = Resultado::with(['proyecto:id,codigo,titulo', 'fase:id,orden,nombre', 'tipo:id,nombre'])
            ->whereIn('proyecto_id', $proyectos->pluck('id'))->orderBy('proyecto_id')->orderBy('fecha')->get()
            ->map(fn (Resultado $r) => [
                'codigo' => $r->proyecto?->codigo, 'titulo_proyecto' => $r->proyecto?->titulo,
                'resultado' => $r->titulo, 'tipo' => $r->tipo?->nombre,
                'fase' => $r->fase ? $r->fase->orden.'. '.$r->fase->nombre : null,
                'fecha' => $r->fecha?->format('Y-m-d'),
                'publico' => $r->es_publico ? 'Sí' : 'No',
                'conformidad' => $r->requiere_conformidad ? (Conformidad::ESTADOS[$r->conformidad_estado] ?? 'Sin pedir') : 'No requiere',
            ])->values()->all();

        return [
            'columnas' => [
                ['codigo', 'Código', 'texto'], ['titulo_proyecto', 'Proyecto', 'texto'], ['resultado', 'Resultado', 'texto'],
                ['tipo', 'Tipo', 'texto'], ['fase', 'Fase', 'texto'], ['fecha', 'Fecha', 'fecha'], ['publico', 'Público', 'texto'],
                ['conformidad', etiqueta('termino.conformidad'), 'texto'],
            ],
            'filas' => $filas,
        ];
    }

    /** Informe de hito del ciclo vigente de cada fase iniciada, frente al umbral configurado. */
    private static function hitos(Collection $proyectos): array
    {
        $umbral = (int) Configuracion::valor('hitos.umbral_cumplimiento', 70);
        $informes = InformeHito::whereIn('proyecto_fase_id', $proyectos->flatMap->fases->pluck('id'))->get()
            ->keyBy(fn ($i) => $i->proyecto_fase_id.'-'.$i->ciclo);

        $filas = [];
        foreach ($proyectos as $p) {
            foreach ($p->fases->sortBy('orden') as $f) {
                if ($f->estado === 'no_iniciada') {
                    continue;
                }
                $i = $informes[$f->id.'-'.$f->ciclo_actual] ?? null;
                $filas[] = [
                    'codigo' => $p->codigo, 'titulo' => $p->titulo, 'fase' => $f->orden.'. '.$f->nombre,
                    'estado_fase' => ProyectoFase::ESTADOS[$f->estado] ?? $f->estado,
                    'informe' => $i ? (InformeHito::ESTADOS[$i->estado] ?? $i->estado) : 'Sin informe',
                    'cumplimiento' => $i?->cumplimiento !== null ? round((float) $i->cumplimiento, 1) : null,
                    'umbral' => $umbral,
                    'alcanza' => $i?->cumplimiento === null ? '—' : ((float) $i->cumplimiento >= $umbral ? 'Sí' : 'No'),
                    'aprobado' => $i?->estado === 'aprobado' ? $i->revisado_at?->format('Y-m-d') : null,
                ];
            }
        }

        return [
            'columnas' => [
                ['codigo', 'Código', 'texto'], ['titulo', 'Proyecto', 'texto'], ['fase', 'Fase', 'texto'], ['estado_fase', 'Estado de la fase', 'texto'],
                ['informe', 'Informe de hito', 'texto'], ['cumplimiento', 'Cumplimiento', 'porcentaje'], ['umbral', 'Umbral', 'porcentaje'],
                ['alcanza', 'Alcanza el umbral', 'texto'], ['aprobado', 'Informe aprobado el', 'fecha'],
            ],
            'filas' => $filas,
        ];
    }

    private static function conformidades(Collection $proyectos): array
    {
        $hoy = now()->startOfDay();
        $filas = Conformidad::with(['proyecto:id,codigo,titulo,entidad_id', 'proyecto.entidad:id,razon_social', 'conformable', 'solicitante:id,nombres,apellidos'])
            ->whereIn('proyecto_id', $proyectos->pluck('id'))->where('estado', 'pendiente')->orderBy('solicitada_at')->get()
            ->map(fn (Conformidad $c) => [
                'codigo' => $c->proyecto?->codigo, 'titulo' => $c->proyecto?->titulo,
                'entidad' => $c->proyecto?->entidad?->razon_social,
                'que' => match ($c->tipo()) {
                    'cierre' => 'Cierre del proyecto',
                    'resultado' => 'Resultado: '.($c->conformable?->titulo ?? '—'),
                    default => etiqueta('termino.entregable').': '.($c->conformable?->titulo ?? '—'),
                },
                'solicitada_por' => $c->solicitante?->nombre_completo,
                'solicitada' => $c->solicitada_at?->format('Y-m-d'),
                'dias' => $c->solicitada_at ? (int) $c->solicitada_at->copy()->startOfDay()->diffInDays($hoy) : null,
            ])->values()->all();

        return [
            'columnas' => [
                ['codigo', 'Código', 'texto'], ['titulo', 'Proyecto', 'texto'], ['entidad', etiqueta('termino.entidad'), 'texto'],
                ['que', 'Qué se pidió', 'texto'], ['solicitada_por', 'Pedida por', 'texto'], ['solicitada', 'Fecha del pedido', 'fecha'],
                ['dias', 'Días pendiente', 'numero'],
            ],
            'filas' => $filas,
        ];
    }

    private static function semaforo(?string $valor): ?string
    {
        return ['verde' => 'Verde', 'ambar' => 'Ámbar', 'rojo' => 'Rojo'][$valor] ?? null;
    }
}
