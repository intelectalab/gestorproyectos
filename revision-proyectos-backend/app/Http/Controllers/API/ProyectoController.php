<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Acta;
use App\Models\Catalogo;
use App\Models\CronogramaActividad;
use App\Models\DeclaracionConflicto;
use App\Models\Entidad;
use App\Models\EntidadContacto;
use App\Models\Entregable;
use App\Models\Fase;
use App\Models\FaseCiclo;
use App\Models\Indicador;
use App\Models\IndicadorMedicion;
use App\Models\Proyecto;
use App\Models\ProyectoDocumento;
use App\Models\ProyectoFase;
use App\Models\ProyectoIntegrante;
use App\Models\RegistroActividad;
use App\Models\Rubrica;
use App\Models\TipoProyecto;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Actividad;
use App\Services\AvanceProyecto;
use App\Services\Configuracion;
use App\Services\Conformidades;
use App\Services\Correlativos;
use App\Services\DocumentosObligatorios;
use App\Services\EquipoProyecto;
use App\Services\FlujoEntregables;
use App\Services\ModulosOpcionales;
use App\Services\Notificador;
use App\Services\PerfilesUsuario;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ProyectoController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $porPagina = min(max((int) $request->input('por_pagina', 15), 5), 100);

        $consulta = Proyecto::with(['entidad.tipo:id,nombre', 'categoria:id,nombre', 'tipoProyecto:id,nombre', 'fases', 'integrantes.usuario:id,nombres,apellidos', 'integrantes.declaracion'])
            ->when($request->filled('q'), function ($q) use ($request) {
                $texto = '%'.trim($request->input('q')).'%';
                $q->where(fn ($w) => $w->where('codigo', 'like', $texto)->orWhere('titulo', 'like', $texto)
                    ->orWhereHas('entidad', fn ($e) => $e->where('razon_social', 'like', $texto)));
            })
            ->when($request->filled('estado'), fn ($q) => $q->where('estado', $request->input('estado')))
            ->when($request->filled('categoria_id'), fn ($q) => $q->where('categoria_id', $request->integer('categoria_id')))
            ->when($request->filled('tipo_proyecto_id'), fn ($q) => $q->where('tipo_proyecto_id', $request->integer('tipo_proyecto_id')))
            ->when($request->filled('tipo_entidad_id'), fn ($q) => $q->whereHas('entidad', fn ($e) => $e->where('tipo_entidad_id', $request->integer('tipo_entidad_id'))))
            ->when($request->filled('jefe_id'), fn ($q) => $q->whereHas('integrantes', fn ($i) => $i->where('user_id', $request->integer('jefe_id'))->where('tipo', 'jefe')))
            ->when($request->filled('fase_orden'), fn ($q) => $q->whereHas('fases', fn ($f) => $f->where('orden', $request->integer('fase_orden'))->activa()))
            ->when($request->input('conflicto') === 'pendiente', fn ($q) => $q->whereHas('integrantes.declaracion', fn ($d) => $d->where('tiene_conflicto', true)->whereNull('atendido_at')))
            ->orderByDesc('id');

        $pagina = AccesoProyectos::filtrar($consulta, $usuario)->paginate($porPagina);
        $pagina->getCollection()->transform(fn (Proyecto $p) => $this->formatoListado($p));

        return response()->json($pagina);
    }

    /** Listas para el asistente y los filtros. */
    public function opciones(Request $request): JsonResponse
    {
        $catalogos = Catalogo::whereIn('codigo', ['categorias_proyecto', 'areas', 'tipos_entidad', 'tipos_documento'])
            ->with(['items' => fn ($q) => $q->where('activo', true)->orderBy('orden')->orderBy('nombre')])
            ->get()
            ->mapWithKeys(fn ($c) => [$c->codigo => $c->items->map(fn ($i) => ['id' => $i->id, 'nombre' => $i->nombre])->values()]);

        $personas = fn (string $slug) => User::where('estado', 'activo')->visiblesPara($request->user())
            ->whereHas('roles', fn ($r) => $r->where('slug', $slug))
            ->with(['perfilJefe.area', 'temas', 'perfilConsultor'])
            ->orderBy('apellidos')->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'nombre' => $u->nombre_completo,
                'area_id' => $slug === 'jefe' ? $u->perfilJefe?->area_id : $u->perfilConsultor?->area_id,
                'detalle' => $slug === 'jefe'
                    ? collect([$u->perfilJefe?->area?->nombre, $u->temas->pluck('nombre')->implode(', ')])->filter()->implode(' · ')
                    : collect([$u->perfilConsultor?->centro_estudios, $u->perfilConsultor?->especialidad])->filter()->implode(' · '),
                'proyectos_activos' => $u->id ? ProyectoIntegrante::where('user_id', $u->id)->where('tipo', $slug)
                    ->whereHas('proyecto', fn ($p) => $p->where('estado', 'en_ejecucion'))->count() : 0,
            ])->values();

        $veTodos = AccesoProyectos::veTodos($request->user());

        return response()->json([
            'categorias' => $catalogos['categorias_proyecto'] ?? [],
            'areas' => $catalogos['areas'] ?? [],
            'tipos_entidad' => $catalogos['tipos_entidad'] ?? [],
            'tipos_documento' => $catalogos['tipos_documento'] ?? [],
            'niveles_documento' => collect(ProyectoDocumento::NIVELES)->map(fn ($n, $v) => ['valor' => $v, 'nombre' => $n])->values(),
            'exigir_documentos' => DocumentosObligatorios::exigidos(),
            'estados' => collect(Proyecto::ESTADOS)->map(fn ($n, $v) => ['valor' => $v, 'nombre' => $n])->values(),
            'campos_publicos' => collect(Proyecto::CAMPOS_PUBLICOS)->map(fn ($n, $v) => ['valor' => $v, 'nombre' => $n])->values(),
            // Tipos de proyecto activos con su plantilla (el tipo se elige al crear el proyecto).
            'tipos_proyecto' => TipoProyecto::where('activo', true)->with('fases.entregables')->orderBy('orden')->orderBy('nombre')->get()
                ->map(fn (TipoProyecto $t) => [
                    'id' => $t->id,
                    'nombre' => $t->nombre,
                    'descripcion' => $t->descripcion,
                    'fases' => $t->fases->map(fn ($f) => [
                        'orden' => $f->orden, 'nombre' => $f->nombre, 'peso' => $f->peso,
                        'entregables' => $f->entregables->map(fn ($e) => ['nombre' => $e->nombre, 'obligatorio' => $e->obligatorio, 'solo_si_etica' => $e->solo_si_etica])->values(),
                    ])->values(),
                ])->values(),
            'rubricas' => Rubrica::where('activo', true)->orderByDesc('es_predeterminada')->orderBy('nombre')->get(['id', 'nombre', 'es_predeterminada']),
            // Solo quien gestiona proyectos necesita las listas de personas y entidades.
            'jefes' => $veTodos ? $personas('jefe') : [],
            'consultores' => $veTodos ? $personas('consultor') : [],
            'entidades' => $veTodos ? Entidad::where('activo', true)->with('contactos')->orderBy('razon_social')->get()
                ->map(fn ($e) => [
                    'id' => $e->id,
                    'nombre' => $e->razon_social,
                    'ruc' => $e->ruc,
                    'contactos' => $e->contactos->map(fn ($c) => ['id' => $c->id, 'nombre' => $c->nombres, 'cargo' => $c->cargo, 'es_principal' => $c->es_principal])->values(),
                ]) : [],
            'prefijo_codigo' => Configuracion::valor('proyectos.prefijo_codigo', 'PIA'),
        ]);
    }

    public function show(Request $request, Proyecto $proyecto): JsonResponse
    {
        AccesoProyectos::verificar($proyecto, $request->user());

        return response()->json($this->formatoDetalle($proyecto, $request->user()));
    }

    public function store(Request $request): JsonResponse
    {
        AccesoProyectos::exigirAdministracion($request->user());
        [$datos, $fases, $equipo, $activar] = $this->validar($request);

        $proyecto = DB::transaction(function () use ($datos, $fases, $equipo, $activar) {
            $proyecto = Proyecto::create([
                ...$datos,
                'codigo' => Correlativos::siguiente('proyecto', Configuracion::valor('proyectos.prefijo_codigo', 'PIA')),
                'estado' => $activar ? 'en_ejecucion' : 'borrador',
            ]);

            // Las fases se copian de la plantilla del tipo, con las fechas de este proyecto.
            foreach (Fase::where('tipo_proyecto_id', $proyecto->tipo_proyecto_id)->orderBy('orden')->get() as $fase) {
                $fechas = $fases[$fase->orden] ?? [];
                $primera = $activar && $fase->orden === 1;
                $proyecto->fases()->create([
                    'fase_id' => $fase->id,
                    'orden' => $fase->orden,
                    'nombre' => $fase->nombre,
                    'peso' => $fase->peso,
                    'fecha_inicio' => $fechas['fecha_inicio'] ?? null,
                    'fecha_fin' => $fechas['fecha_fin'] ?? null,
                    'estado' => $primera ? 'en_curso' : 'no_iniciada',
                    'fecha_inicio_real' => $primera ? now()->toDateString() : null,
                ]);
            }

            EquipoProyecto::sincronizar($proyecto, $equipo);
            $this->alActualizar($proyecto);

            return $proyecto;
        });

        return response()->json([
            'message' => $activar
                ? "Proyecto {$proyecto->codigo} creado y en ejecución. Los jefes asignados deben declarar si tienen conflicto de interés."
                : "Borrador {$proyecto->codigo} guardado. Puede completarlo y activarlo después.",
            'proyecto' => ['id' => $proyecto->id, 'codigo' => $proyecto->codigo],
        ], 201);
    }

    public function update(Request $request, Proyecto $proyecto): JsonResponse
    {
        AccesoProyectos::exigirAdministracion($request->user());
        if (in_array($proyecto->estado, ['culminado', 'archivado'], true)) {
            abort(422, 'El proyecto está '.mb_strtolower(Proyecto::ESTADOS[$proyecto->estado]).' y ya no se puede editar.');
        }

        [$datos, $fases, $equipo, $activar] = $this->validar($request, $proyecto);
        // Se guarda antes: al recalcular el avance el proyecto se vuelve a guardar y wasChanged ya no lo refleja.
        $activado = $activar && $proyecto->estado === 'borrador';

        DB::transaction(function () use ($proyecto, $datos, $fases, $equipo, $activar) {
            $proyecto->update($datos);

            foreach ($proyecto->fases as $fase) {
                $fechas = $fases[$fase->orden] ?? [];
                $fase->update(['fecha_inicio' => $fechas['fecha_inicio'] ?? null, 'fecha_fin' => $fechas['fecha_fin'] ?? null]);
            }

            if ($activar && $proyecto->estado === 'borrador') {
                $proyecto->update(['estado' => 'en_ejecucion']);
                $proyecto->fases()->where('orden', 1)->first()?->update(['estado' => 'en_curso', 'fecha_inicio_real' => now()->toDateString()]);
            }

            EquipoProyecto::sincronizar($proyecto, $equipo);
            $this->alActualizar($proyecto);
        });

        return response()->json([
            'message' => $activado ? 'Proyecto activado: ya está en ejecución.' : 'Proyecto guardado.',
            'proyecto' => ['id' => $proyecto->id, 'codigo' => $proyecto->codigo],
        ]);
    }

    /** Suspender, reanudar o archivar. Culminar se hace al aprobar la ultima fase. */
    public function cambiarEstado(Request $request, Proyecto $proyecto): JsonResponse
    {
        AccesoProyectos::exigirAdministracion($request->user());
        $datos = $request->validate([
            'estado' => ['required', Rule::in(['en_ejecucion', 'suspendido', 'archivado'])],
            'motivo' => ['required', 'string', 'min:5', 'max:500'],
        ], ['motivo.required' => 'Indique el motivo del cambio de estado.'], ['motivo' => 'motivo']);

        $permitidos = [
            'en_ejecucion' => ['suspendido'],
            'suspendido' => ['en_ejecucion'],
            'archivado' => ['borrador', 'suspendido', 'culminado'],
        ];
        if (! in_array($proyecto->estado, $permitidos[$datos['estado']], true)) {
            abort(422, 'No se puede pasar de "'.Proyecto::ESTADOS[$proyecto->estado].'" a "'.Proyecto::ESTADOS[$datos['estado']].'".');
        }

        $anterior = $proyecto->estado;
        $proyecto->forceFill(['estado' => $datos['estado']])->saveQuietly();
        Actividad::registrar('proyectos', 'estado', 'Cambió el estado del proyecto '.$proyecto->codigo.' a "'.Proyecto::ESTADOS[$datos['estado']].'". Motivo: '.$datos['motivo'],
            $proyecto, ['estado' => $anterior], ['estado' => $datos['estado'], 'motivo' => $datos['motivo']]);
        $this->alActualizar($proyecto);
        Notificador::enviar(Notificador::equipo($proyecto), 'proyecto_estado', 'El proyecto '.$proyecto->codigo.' ahora está "'.Proyecto::ESTADOS[$datos['estado']].'"',
            'Motivo: '.$datos['motivo'], '/proyectos/'.$proyecto->id, $proyecto);

        return response()->json(['message' => 'El proyecto ahora está "'.Proyecto::ESTADOS[$datos['estado']].'".']);
    }

    public function updatePublicacion(Request $request, Proyecto $proyecto): JsonResponse
    {
        AccesoProyectos::exigirAdministracion($request->user());
        $datos = $request->validate([
            'publicado' => ['required', 'boolean'],
            'visibilidad_publica' => ['present', 'array'],
            'visibilidad_publica.*' => [Rule::in(array_keys(Proyecto::CAMPOS_PUBLICOS))],
        ]);
        $proyecto->update($datos);

        return response()->json(['message' => $datos['publicado'] ? 'Visibilidad guardada: el proyecto se mostrará en el portal público.' : 'El proyecto ya no se muestra en el portal público.']);
    }

    public function destroy(Request $request, Proyecto $proyecto): JsonResponse
    {
        AccesoProyectos::exigirAdministracion($request->user());

        $proyecto->delete();

        return response()->json(['message' => "El proyecto {$proyecto->codigo} se envió a la Papelera."]);
    }

    /** Cambios del proyecto y de sus fases, equipo, documentos, entregables, cronograma, actas e indicadores. */
    public function historial(Request $request, Proyecto $proyecto): JsonResponse
    {
        AccesoProyectos::verificar($proyecto, $request->user());

        $relacionados = [
            Proyecto::class => [$proyecto->id],
            ProyectoFase::class => $proyecto->fases()->pluck('id')->all(),
            ProyectoIntegrante::class => ProyectoIntegrante::withTrashed()->where('proyecto_id', $proyecto->id)->pluck('id')->all(),
            ProyectoDocumento::class => ProyectoDocumento::withTrashed()->where('proyecto_id', $proyecto->id)->pluck('id')->all(),
            Entregable::class => Entregable::withTrashed()->where('proyecto_id', $proyecto->id)->pluck('id')->all(),
            FaseCiclo::class => FaseCiclo::whereIn('proyecto_fase_id', $proyecto->fases()->pluck('id'))->pluck('id')->all(),
            CronogramaActividad::class => CronogramaActividad::withTrashed()->where('proyecto_id', $proyecto->id)->pluck('id')->all(),
            Acta::class => Acta::withTrashed()->where('proyecto_id', $proyecto->id)->pluck('id')->all(),
            Indicador::class => Indicador::withTrashed()->where('proyecto_id', $proyecto->id)->pluck('id')->all(),
            IndicadorMedicion::class => IndicadorMedicion::withTrashed()->whereIn('indicador_id', Indicador::withTrashed()->where('proyecto_id', $proyecto->id)->select('id'))->pluck('id')->all(),
            DeclaracionConflicto::class => DeclaracionConflicto::whereIn('proyecto_integrante_id',
                ProyectoIntegrante::withTrashed()->where('proyecto_id', $proyecto->id)->pluck('id'))->pluck('id')->all(),
        ];

        $registros = RegistroActividad::with('usuario:id,nombres,apellidos')
            ->visiblePara($request->user())
            ->where(function ($q) use ($relacionados) {
                foreach ($relacionados as $tipo => $ids) {
                    if ($ids) {
                        $q->orWhere(fn ($w) => $w->where('auditable_type', $tipo)->whereIn('auditable_id', $ids));
                    }
                }
            })
            ->orderByDesc('created_at')->orderByDesc('id')->limit(200)->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'fecha' => $r->created_at?->format('Y-m-d H:i:s'),
                'usuario' => $r->usuario ? $r->usuario->nombre_completo : 'Sistema',
                'accion' => $r->accion,
                'descripcion' => $r->descripcion,
            ]);

        return response()->json($registros);
    }

    /** Declaraciones de conflicto pendientes del jefe que consulta. */
    public function misDeclaraciones(Request $request): JsonResponse
    {
        $pendientes = DeclaracionConflicto::whereNull('tiene_conflicto')
            ->whereHas('integrante', fn ($i) => $i->where('user_id', $request->user()->id))
            ->with('integrante.proyecto:id,codigo,titulo')
            ->get()
            ->filter(fn ($d) => $d->integrante?->proyecto && ! $d->integrante->trashed())
            ->map(fn ($d) => ['proyecto_id' => $d->integrante->proyecto->id, 'codigo' => $d->integrante->proyecto->codigo, 'titulo' => $d->integrante->proyecto->titulo])
            ->values();

        return response()->json($pendientes);
    }

    /**
     * Valida el formulario del asistente.
     * accion = borrador (solo exige entidad y titulo) | activar | guardar.
     * @return array{0: array, 1: array, 2: array, 3: bool}
     */
    private function validar(Request $request, ?Proyecto $proyecto = null): array
    {
        $accion = $request->input('accion', 'guardar');
        $activar = $accion === 'activar';
        // Un borrador nuevo o guardado como borrador acepta datos incompletos.
        $completo = $activar || ($proyecto && $proyecto->estado !== 'borrador');
        $requerido = $completo ? 'required' : 'nullable';
        $item = fn (string $codigo) => Rule::exists('catalogo_items', 'id')
            ->where('catalogo_id', Catalogo::where('codigo', $codigo)->value('id'))->whereNull('deleted_at');

        // Sin rubrica elegida se usa la predeterminada.
        if (! $request->filled('rubrica_id')) {
            $request->merge(['rubrica_id' => $proyecto?->rubrica_id ?? Rubrica::where('es_predeterminada', true)->value('id')]);
        }

        // El tipo se elige al crear el proyecto y no cambia (sus fases son una copia de esa plantilla).
        if ($proyecto) {
            $request->merge(['tipo_proyecto_id' => $proyecto->tipo_proyecto_id]);
        }
        $etica = ModulosOpcionales::activo('etica');
        $trl = ModulosOpcionales::activo('trl');
        $nivelTrl = ['nullable', 'integer', 'between:1,9'];

        $datos = $request->validate([
            'accion' => ['nullable', Rule::in(['borrador', 'activar', 'guardar'])],
            'tipo_proyecto_id' => ['required', 'integer', $proyecto
                ? Rule::exists('tipos_proyecto', 'id')
                : Rule::exists('tipos_proyecto', 'id')->where('activo', true)->whereNull('deleted_at')],
            'linea_investigacion' => ['nullable', 'string', 'max:200'],
            'involucra_personas' => ['nullable', 'boolean'],
            'trl_inicial' => $nivelTrl,
            'trl_meta' => [...$nivelTrl, ...($request->filled('trl_inicial') ? ['gte:trl_inicial'] : [])],
            'trl_actual' => $nivelTrl,
            'entidad_id' => ['required', 'integer', Rule::exists('entidades', 'id')->whereNull('deleted_at')],
            'contacto_principal_id' => ['nullable', 'integer'],
            'titulo' => ['required', 'string', 'min:10', 'max:300'],
            'categoria_id' => [$requerido, 'nullable', 'integer', $item('categorias_proyecto')],
            'area_id' => ['nullable', 'integer', $item('areas')],
            'rubrica_id' => [$requerido, 'nullable', 'integer', Rule::exists('rubricas', 'id')->whereNull('deleted_at')],
            'fecha_inicio' => [$requerido, 'nullable', 'date'],
            'fecha_fin' => [$requerido, 'nullable', 'date', ...($request->filled('fecha_inicio') ? ['after:fecha_inicio'] : [])],
            'resumen' => [$requerido, 'nullable', 'string', 'max:400'],
            'descripcion' => ['nullable', 'string', 'max:20000'],
            'objetivo_general' => [$requerido, 'nullable', 'string', 'max:2000'],
            'objetivos_especificos' => ['nullable', 'string', 'max:5000'],
            'publicado' => ['nullable', 'boolean'],
            'visibilidad_publica' => ['nullable', 'array'],
            'visibilidad_publica.*' => [Rule::in(array_keys(Proyecto::CAMPOS_PUBLICOS))],
            'fases' => ['nullable', 'array', 'max:10'],
            'fases.*.orden' => ['required', 'integer', 'between:1,10'],
            'fases.*.fecha_inicio' => [$requerido, 'nullable', 'date'],
            'fases.*.fecha_fin' => [$requerido, 'nullable', 'date'],
            'equipo' => ['nullable', 'array'],
            'equipo.jefe_principal_id' => ['nullable', 'integer'],
            'equipo.co_jefe_id' => ['nullable', 'integer'],
            'equipo.consultores' => ['nullable', 'array', 'max:10'],
            'equipo.consultores.*.user_id' => ['nullable', 'integer'],
            'equipo.consultores.*.principal' => ['nullable', 'boolean'],
        ], [
            'entidad_id.required' => 'Seleccione la '.mb_strtolower(etiqueta('termino.entidad')).' del proyecto.',
            'tipo_proyecto_id.required' => 'Seleccione el '.mb_strtolower(etiqueta('termino.tipo_proyecto')).'.',
            'tipo_proyecto_id.exists' => 'El tipo de proyecto elegido no existe o está desactivado.',
            'trl_meta.gte' => 'El TRL meta no puede ser menor que el TRL inicial.',
            'trl_inicial.between' => 'El TRL va de 1 a 9.',
            'trl_meta.between' => 'El TRL va de 1 a 9.',
            'trl_actual.between' => 'El TRL va de 1 a 9.',
            'entidad_id.exists' => 'La entidad seleccionada no existe o está en la Papelera.',
            'titulo.min' => 'El título debe tener al menos 10 caracteres.',
            'fecha_fin.after' => 'La fecha de fin debe ser posterior a la fecha de inicio.',
            'fases.*.fecha_inicio.required' => 'Indique las fechas de todas las fases.',
            'fases.*.fecha_fin.required' => 'Indique las fechas de todas las fases.',
            'categoria_id.exists' => 'La categoría seleccionada no existe o fue eliminada.',
            'rubrica_id.exists' => 'La rúbrica seleccionada no existe o fue eliminada.',
        ], [
            'titulo' => mb_strtolower(etiqueta('campo.titulo')),
            'linea_investigacion' => mb_strtolower(etiqueta('campo.linea_investigacion')),
            'categoria_id' => mb_strtolower(etiqueta('campo.categoria')),
            'area_id' => mb_strtolower(etiqueta('campo.area')),
            'rubrica_id' => mb_strtolower(etiqueta('termino.rubrica')),
            'fecha_inicio' => mb_strtolower(etiqueta('campo.fecha_inicio')),
            'fecha_fin' => mb_strtolower(etiqueta('campo.fecha_fin')),
            'resumen' => mb_strtolower(etiqueta('campo.resumen')),
            'objetivo_general' => mb_strtolower(etiqueta('campo.objetivo_general')),
            'objetivos_especificos' => mb_strtolower(etiqueta('campo.objetivos_especificos')),
        ]);

        // Una entidad nueva debe estar activa; si el proyecto ya la tenia, se respeta.
        $entidad = Entidad::find($datos['entidad_id']);
        if (! $entidad->activo && $proyecto?->entidad_id !== $entidad->id) {
            throw ValidationException::withMessages(['entidad_id' => 'La entidad "'.$entidad->razon_social.'" está inactiva. Actívela o elija otra.']);
        }
        if (! empty($datos['contacto_principal_id'])
            && ! EntidadContacto::where('id', $datos['contacto_principal_id'])->where('entidad_id', $entidad->id)->exists()) {
            throw ValidationException::withMessages(['contacto_principal_id' => 'El contacto elegido no pertenece a la entidad seleccionada.']);
        }

        $fases = $this->validarFases($datos, $completo, $proyecto);
        $equipo = EquipoProyecto::validar($datos['equipo'] ?? [], $completo);

        $campos = collect($datos)->only([
            'entidad_id', 'tipo_proyecto_id', 'contacto_principal_id', 'titulo', 'categoria_id', 'area_id', 'linea_investigacion', 'rubrica_id',
            'fecha_inicio', 'fecha_fin', 'resumen', 'descripcion', 'objetivo_general', 'objetivos_especificos', 'publicado', 'visibilidad_publica',
        ])->all();
        // Con el modulo apagado, sus campos no se tocan (se conservan los datos guardados).
        if ($etica) {
            $campos['involucra_personas'] = (bool) ($datos['involucra_personas'] ?? false);
        }
        if ($trl) {
            foreach (['trl_inicial', 'trl_meta', 'trl_actual'] as $campoTrl) {
                $campos[$campoTrl] = $datos[$campoTrl] ?? null;
            }
        }
        $campos['publicado'] = (bool) ($campos['publicado'] ?? false);
        $campos['visibilidad_publica'] = array_values(array_unique($campos['visibilidad_publica'] ?? []));

        // Pasar a "En ejecucion" exige los documentos obligatorios (F8).
        if ($activar && (! $proyecto || $proyecto->estado === 'borrador')) {
            DocumentosObligatorios::exigir($proyecto, (bool) ($campos['involucra_personas'] ?? $proyecto?->involucra_personas));
        }

        return [$campos, $fases, $equipo, $activar];
    }

    /**
     * Fechas de las fases: dentro del periodo del proyecto, inicio antes del fin
     * y en orden (una fase no empieza antes de que termine la anterior).
     * @return array<int, array{fecha_inicio: ?string, fecha_fin: ?string}>
     */
    private function validarFases(array $datos, bool $completo, ?Proyecto $proyecto = null): array
    {
        // Las fases son las del proyecto (si ya existe) o las de la plantilla de su tipo.
        $nombres = $proyecto
            ? $proyecto->fases()->orderBy('orden')->pluck('nombre', 'orden')
            : Fase::where('tipo_proyecto_id', $datos['tipo_proyecto_id'])->orderBy('orden')->pluck('nombre', 'orden');
        $total = $nombres->count();

        $fases = collect($datos['fases'] ?? [])->keyBy('orden')->filter(fn ($f, $orden) => $nombres->has($orden))->map(fn ($f) => [
            'fecha_inicio' => $f['fecha_inicio'] ?? null,
            'fecha_fin' => $f['fecha_fin'] ?? null,
        ])->all();

        if ($completo && count($fases) !== $total) {
            throw ValidationException::withMessages(['fases' => "Indique las fechas de las {$total} fases."]);
        }

        $inicioProyecto = ! empty($datos['fecha_inicio']) ? Carbon::parse($datos['fecha_inicio']) : null;
        $finProyecto = ! empty($datos['fecha_fin']) ? Carbon::parse($datos['fecha_fin']) : null;
        $finAnterior = null;
        $errores = [];

        foreach ($nombres->keys() as $orden) {
            $f = $fases[$orden] ?? null;
            if (! $f || ! $f['fecha_inicio'] || ! $f['fecha_fin']) {
                $finAnterior = null;
                continue;
            }
            $nombre = $nombres[$orden] ?? "Fase {$orden}";
            $inicio = Carbon::parse($f['fecha_inicio']);
            $fin = Carbon::parse($f['fecha_fin']);

            if ($fin->lt($inicio)) {
                $errores[] = "En \"{$nombre}\" la fecha de fin es anterior a la de inicio.";
            }
            if ($inicioProyecto && $inicio->lt($inicioProyecto) || $finProyecto && $fin->gt($finProyecto)) {
                $errores[] = "\"{$nombre}\" debe estar dentro del periodo del proyecto.";
            }
            if ($finAnterior && $inicio->lt($finAnterior)) {
                $errores[] = "\"{$nombre}\" empieza antes de que termine la fase anterior.";
            }
            $finAnterior = $fin;
        }

        if ($errores) {
            throw ValidationException::withMessages(['fases' => implode(' ', $errores)]);
        }

        return $fases;
    }

    /** Crea los entregables de la fase en curso, los asigna al equipo y recalcula avance y semaforo. */
    private function alActualizar(Proyecto $proyecto): void
    {
        FlujoEntregables::asegurarProyecto($proyecto);
        FlujoEntregables::sincronizarAsignados($proyecto);
        AvanceProyecto::recalcular($proyecto);
    }

    private function nombreIntegrante(Proyecto $p, string $cargo): ?string
    {
        return $p->integrantes->firstWhere('cargo', $cargo)?->usuario?->nombre_completo;
    }

    private function formatoListado(Proyecto $p): array
    {
        $fase = $p->faseActual();

        return [
            'id' => $p->id,
            'codigo' => $p->codigo,
            'titulo' => $p->titulo,
            'entidad' => $p->entidad?->razon_social,
            'tipo_entidad' => $p->entidad?->tipo?->nombre,
            'categoria' => $p->categoria?->nombre,
            'tipo_proyecto' => $p->tipoProyecto?->nombre,
            'fase_actual' => $p->estado === 'culminado' ? null : ($fase ? ['orden' => $fase->orden, 'nombre' => $fase->nombre] : null),
            'avance' => $p->avance,
            'semaforo' => $p->semaforo,
            'estado' => $p->estado,
            'estado_nombre' => Proyecto::ESTADOS[$p->estado] ?? $p->estado,
            'jefe_principal' => $this->nombreIntegrante($p, 'jefe_principal'),
            'fecha_inicio' => $p->fecha_inicio?->format('Y-m-d'),
            'fecha_fin' => $p->fecha_fin?->format('Y-m-d'),
            'publicado' => $p->publicado,
            'conflicto_pendiente' => $p->integrantes->contains(fn ($i) => $i->declaracion?->estado() === 'con_conflicto'),
            'declaraciones_pendientes' => $p->integrantes->filter(fn ($i) => $i->declaracion?->estado() === 'pendiente')->count(),
        ];
    }

    private function formatoDetalle(Proyecto $p, User $usuario): array
    {
        $contraparte = AccesoProyectos::esContraparte($usuario);
        $p->load(['entidad.tipo:id,nombre', 'entidad.contactos', 'contactoPrincipal', 'categoria:id,nombre', 'area:id,nombre', 'rubrica:id,nombre',
            'fases', 'integrantes.usuario', 'integrantes.declaracion.atendidoPor:id,nombres,apellidos']);
        $miIntegracion = $p->integrantes->firstWhere('user_id', $usuario->id);
        $fotos = PerfilesUsuario::fotos($p->integrantes->pluck('user_id'));
        $ctivitae = ModulosOpcionales::activo('ctivitae');
        if ($ctivitae) {
            $p->load(['integrantes.usuario.perfilJefe', 'integrantes.usuario.perfilConsultor']);
        }
        $puedeEditar = $usuario->puede('proyectos', 'editar') && AccesoProyectos::veTodos($usuario);

        return [
            ...$this->formatoListado($p),
            'entidad_id' => $p->entidad_id,
            'entidad_ruc' => $p->entidad?->ruc,
            'contacto_principal_id' => $p->contacto_principal_id,
            'contacto_principal' => $p->contactoPrincipal?->only(['nombres', 'cargo', 'email', 'celular']),
            'contactos_entidad' => $p->entidad?->contactos->map(fn ($c) => $c->only(['id', 'nombres', 'cargo', 'email', 'celular', 'telefono', 'es_principal']))->values() ?? [],
            'categoria_id' => $p->categoria_id,
            'tipo_proyecto_id' => $p->tipo_proyecto_id,
            'linea_investigacion' => $p->linea_investigacion,
            'involucra_personas' => $p->involucra_personas,
            'trl_inicial' => $p->trl_inicial,
            'trl_meta' => $p->trl_meta,
            'trl_actual' => $p->trl_actual,
            'avance_planificado' => $p->avance_planificado,
            'area_id' => $p->area_id,
            'area' => $p->area?->nombre,
            'rubrica_id' => $p->rubrica_id,
            'rubrica' => $p->rubrica?->nombre,
            'resumen' => $p->resumen,
            'descripcion' => $p->descripcion,
            'objetivo_general' => $p->objetivo_general,
            'objetivos_especificos' => $p->objetivos_especificos,
            'visibilidad_publica' => $p->visibilidad_publica ?? [],
            'fases' => $p->fases->map(fn ($f) => [
                'id' => $f->id, 'orden' => $f->orden, 'nombre' => $f->nombre, 'peso' => $f->peso,
                'fecha_inicio' => $f->fecha_inicio?->format('Y-m-d'), 'fecha_fin' => $f->fecha_fin?->format('Y-m-d'),
                'fecha_inicio_real' => $f->fecha_inicio_real?->format('Y-m-d'), 'fecha_fin_real' => $f->fecha_fin_real?->format('Y-m-d'),
                'estado' => $f->estado, 'estado_nombre' => ProyectoFase::ESTADOS[$f->estado] ?? $f->estado, 'ciclo' => $f->ciclo_actual,
            ])->values(),
            'integrantes' => $p->integrantes->sortBy(fn ($i) => array_search($i->cargo, array_keys(ProyectoIntegrante::CARGOS), true))
                ->map(fn ($i) => [
                    'id' => $i->id,
                    'user_id' => $i->user_id,
                    'nombre' => $i->usuario?->nombre_completo,
                    'foto_id' => $fotos[$i->user_id] ?? null,
                    // CTI Vitae y ORCID del perfil (modulo opcional), sin datos de contacto para la contraparte.
                    'cti_vitae_url' => $ctivitae ? ($i->tipo === 'jefe' ? $i->usuario?->perfilJefe?->cti_vitae_url : $i->usuario?->perfilConsultor?->cti_vitae_url) : null,
                    'orcid' => $ctivitae ? ($i->tipo === 'jefe' ? $i->usuario?->perfilJefe?->orcid : $i->usuario?->perfilConsultor?->orcid) : null,
                    'email' => $contraparte ? null : $i->usuario?->email,
                    'tipo' => $i->tipo,
                    'cargo' => $i->cargo,
                    'cargo_nombre' => EquipoProyecto::cargo($i),
                    'desde' => $i->desde?->format('Y-m-d'),
                    'declaracion' => ! $contraparte && $i->declaracion ? [
                        'id' => $i->declaracion->id,
                        'estado' => $i->declaracion->estado(),
                        'descripcion' => $i->declaracion->descripcion,
                        'declarado_at' => $i->declaracion->declarado_at?->format('Y-m-d H:i:s'),
                        'resolucion' => $i->declaracion->resolucion,
                        'atendido_por' => $i->declaracion->atendidoPor ? $i->declaracion->atendidoPor->nombre_completo : null,
                        'atendido_at' => $i->declaracion->atendido_at?->format('Y-m-d H:i:s'),
                    ] : null,
                ])->values(),
            'equipo' => EquipoProyecto::actual($p),
            'documentos_obligatorios' => [
                'exigidos' => DocumentosObligatorios::exigidos(),
                'lista' => DocumentosObligatorios::estado($p),
            ],
            'avance_detalle' => AvanceProyecto::calcular($p),
            'es_contraparte' => $contraparte,
            'conformidades' => ModulosOpcionales::activo('contraparte') ? Conformidades::resumenProyecto($p) : null,
            'permisos' => [
                'editar' => $puedeEditar && ! in_array($p->estado, ['culminado', 'archivado'], true),
                'cambiar_estado' => $puedeEditar,
                // El portal muestra tambien los culminados: su visibilidad se puede cambiar.
                'publicar' => $puedeEditar,
                'eliminar' => $usuario->puede('proyectos', 'eliminar') && AccesoProyectos::veTodos($usuario),
                'documentos' => $puedeEditar || ($miIntegracion?->tipo === 'jefe'),
                'atender_conflictos' => $puedeEditar,
                'declarar_conflicto' => $miIntegracion?->tipo === 'jefe' && $miIntegracion->declaracion?->estado() === 'pendiente',
            ],
        ];
    }
}
