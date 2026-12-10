<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Archivo;
use App\Models\Catalogo;
use App\Models\Entregable;
use App\Models\EntregableMensaje;
use App\Models\EntregableMensajeLectura;
use App\Models\InformeHito;
use App\Models\Proyecto;
use App\Models\ProyectoFase;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Actividad;
use App\Services\Archivos;
use App\Services\AvanceProyecto;
use App\Services\Calificador;
use App\Services\FlujoEntregables;
use App\Services\HtmlSeguro;
use App\Services\ModulosOpcionales;
use App\Services\Notificador;
use App\Services\PerfilesUsuario;
use App\Services\RelacionLogica;
use App\Services\RolProyecto;
use App\Traits\ValidaUnicidad;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Entregables de las fases y hilos de consulta.
 *
 * Quien hace que:
 *  - Administrador: ve todo; crea, edita y elimina entregables.
 *  - Jefe del proyecto: lo mismo en sus proyectos, y ademas observa,
 *    completa y califica.
 *  - Consultor: ve los entregables que tiene asignados y las consultas de sus
 *    proyectos; responde, adjunta archivos y entrega para revision.
 */
class EntregableController extends Controller
{
    use ValidaUnicidad;

    private const EXTENSIONES = 'pdf,doc,docx,xls,xlsx,ppt,pptx,zip,rar,jpg,jpeg,png,txt,csv';

    /** Bandeja: lo que le toca a cada persona en todos sus proyectos. */
    public function index(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $porPagina = min(max((int) $request->input('por_pagina', 15), 5), 100);
        $vista = $request->input('vista', 'por_atender');

        $consulta = $this->alcance($usuario)
            ->with(['proyecto:id,codigo,titulo,estado', 'fase:id,orden,nombre,ciclo_actual,estado', 'tipoEntregable:id,nombre', 'asignados:id,nombres,apellidos'])
            ->withCount(['mensajes', 'mensajes as sin_leer' => $this->sinLeer($usuario)])
            ->withMax('mensajes', 'created_at')
            // Solo el ciclo vigente de cada fase; los ciclos anteriores se ven en el proyecto.
            ->whereHas('fase', fn ($f) => $f->whereColumn('proyecto_fases.ciclo_actual', 'entregables.ciclo'))
            ->when($request->filled('q'), function ($q) use ($request) {
                $texto = '%'.trim($request->input('q')).'%';
                $q->where(fn ($w) => $w->where('titulo', 'like', $texto)
                    ->orWhereHas('proyecto', fn ($p) => $p->where('codigo', 'like', $texto)->orWhere('titulo', 'like', $texto)));
            })
            ->when($request->filled('proyecto_id'), fn ($q) => $q->where('proyecto_id', $request->integer('proyecto_id')))
            ->when($request->filled('tipo'), fn ($q) => $q->where('tipo', $request->input('tipo')))
            ->when($request->filled('estado'), fn ($q) => $q->where('estado', $request->input('estado')));

        match ($vista) {
            'por_atender' => $this->porAtender($consulta, $usuario),
            'vencidos' => $consulta->where('tipo', 'entregable')->where('estado', '!=', 'completado')->whereDate('fecha_limite', '<', now()->toDateString()),
            default => null,
        };

        $pagina = $consulta->orderByRaw('CASE WHEN entregables.fecha_limite IS NULL THEN 1 ELSE 0 END')
            ->orderBy('fecha_limite')->orderByDesc('id')->paginate($porPagina);
        $pagina->getCollection()->transform(fn (Entregable $e) => $this->formatoListado($e));

        $base = fn () => $this->alcance($usuario)->whereHas('fase', fn ($f) => $f->whereColumn('proyecto_fases.ciclo_actual', 'entregables.ciclo'));

        return response()->json([
            ...$pagina->toArray(),
            'contadores' => [
                'por_atender' => $this->porAtender($base(), $usuario)->count(),
                'vencidos' => $base()->where('tipo', 'entregable')->where('estado', '!=', 'completado')->whereDate('fecha_limite', '<', now()->toDateString())->count(),
            ],
            'rol' => $this->rolBandeja($usuario),
            'proyectos' => AccesoProyectos::filtrar(Proyecto::query(), $usuario)->whereIn('estado', ['en_ejecucion', 'suspendido', 'culminado'])
                ->orderByDesc('id')->get(['id', 'codigo', 'titulo'])->map(fn ($p) => ['id' => $p->id, 'nombre' => $p->codigo.' - '.$p->titulo]),
            'estados' => collect(Entregable::ESTADOS)->map(fn ($n, $v) => ['valor' => $v, 'nombre' => $n])->values(),
        ]);
    }

    /** Entregables, consultas y avance de un proyecto, agrupados por fase. */
    public function porProyecto(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = $this->contexto($proyecto, $usuario);

        $entregables = $this->alcance($usuario)->where('proyecto_id', $proyecto->id)
            ->with(['tipoEntregable:id,nombre', 'asignados:id,nombres,apellidos'])
            ->withCount(['mensajes', 'mensajes as sin_leer' => $this->sinLeer($usuario)])->withMax('mensajes', 'created_at')
            ->orderBy('ciclo')->orderByRaw('CASE WHEN fase_entregable_base_id IS NULL THEN 1 ELSE 0 END')->orderBy('id')
            ->get();

        $proyecto->load('fases.ciclos.aprobador:id,nombres,apellidos', 'fases.ciclos.reabridor:id,nombres,apellidos', 'fases.ciclos.calificacion');
        $avance = AvanceProyecto::calcular($proyecto);
        $ultimaAprobada = $proyecto->fases->where('estado', 'aprobada')->sortByDesc('orden')->first();
        // Estado del informe de hito del ciclo actual de cada fase (F7).
        $informes = InformeHito::whereIn('proyecto_fase_id', $proyecto->fases->pluck('id'))->get(['proyecto_fase_id', 'ciclo', 'estado', 'cumplimiento'])
            ->keyBy(fn ($i) => $i->proyecto_fase_id.'-'.$i->ciclo);

        $fases = $proyecto->fases->map(function (ProyectoFase $f) use ($entregables, $avance, $ctx, $proyecto, $ultimaAprobada, $informes) {
            $propios = $entregables->where('proyecto_fase_id', $f->id)->where('tipo', 'entregable');
            $pendientes = $propios->where('ciclo', $f->ciclo_actual)->where('obligatorio', true)->where('estado', '!=', 'completado');

            return [
                'id' => $f->id,
                'orden' => $f->orden,
                'nombre' => $f->nombre,
                'peso' => $f->peso,
                'estado' => $f->estado,
                'estado_nombre' => ProyectoFase::ESTADOS[$f->estado] ?? $f->estado,
                'ciclo' => $f->ciclo_actual,
                'fecha_inicio' => $f->fecha_inicio?->format('Y-m-d'),
                'fecha_fin' => $f->fecha_fin?->format('Y-m-d'),
                'avance' => $avance['por_fase'][$f->orden] ?? 0,
                'obligatorios_pendientes' => $pendientes->pluck('titulo')->values(),
                'informe' => ($i = $informes[$f->id.'-'.$f->ciclo_actual] ?? null)
                    ? ['estado' => $i->estado, 'estado_nombre' => InformeHito::ESTADOS[$i->estado], 'cumplimiento' => $i->cumplimiento] : null,
                'ciclos' => $f->ciclos->map(fn ($c) => [
                    'ciclo' => $c->ciclo,
                    'nota' => $c->nota,
                    'nivel' => $c->calificacion?->nivel,
                    'comentario' => $c->comentario,
                    'aprobado_por' => $c->aprobador?->nombre_completo,
                    'aprobado_at' => $c->aprobado_at?->format('Y-m-d H:i:s'),
                    'reabierto_por' => $c->reabridor?->nombre_completo,
                    'reabierto_at' => $c->reabierto_at?->format('Y-m-d H:i:s'),
                    'motivo_reapertura' => $c->motivo_reapertura,
                ])->values(),
                'entregables' => $propios->map(fn ($e) => $this->formatoListado($e, false))->values(),
                'puede_aprobar' => $ctx['aprueba'] && $proyecto->estado === 'en_ejecucion' && $f->esActiva(),
                'puede_reabrir' => $ctx['reabre'] && in_array($proyecto->estado, ['en_ejecucion', 'culminado'], true)
                    && $ultimaAprobada?->id === $f->id,
            ];
        })->values();

        $rubrica = $proyecto->rubrica()->with(['criterios', 'niveles'])->first();

        return response()->json([
            'proyecto' => ['id' => $proyecto->id, 'codigo' => $proyecto->codigo, 'titulo' => $proyecto->titulo, 'estado' => $proyecto->estado],
            'avance' => $avance,
            'fases' => $fases,
            'consultas' => $entregables->where('tipo', 'consulta')->sortByDesc('mensajes_max_created_at')->map(fn ($e) => $this->formatoListado($e, false))->values(),
            'consultores' => $proyecto->integrantes()->where('tipo', 'consultor')->with('usuario:id,nombres,apellidos')->get()
                ->map(fn ($i) => ['id' => $i->user_id, 'nombre' => $i->usuario?->nombre_completo])->values(),
            'tipos_entregable' => $this->tiposEntregable(),
            'rubrica' => $rubrica ? $this->formatoRubrica($rubrica) : null,
            'permisos' => [
                'gestionar' => $ctx['gestiona'] && $proyecto->estado === 'en_ejecucion',
                'consultar' => ($ctx['es_jefe'] || $ctx['es_consultor']) && $proyecto->estado === 'en_ejecucion',
                'rol' => $ctx['rol'],
            ],
        ]);
    }

    /** Hilo completo de un entregable o consulta. */
    public function show(Request $request, Entregable $entregable): JsonResponse
    {
        $usuario = $request->user();
        $this->verificarAcceso($entregable, $usuario);
        $proyecto = $entregable->proyecto;
        $ctx = $this->contexto($proyecto, $usuario);
        $entregable->load(['fase', 'tipoEntregable:id,nombre', 'asignados:id,nombres,apellidos', 'rubrica.criterios', 'rubrica.niveles',
            'mensajes.autor:id,nombres,apellidos', 'mensajes.adjuntos.autor:id,nombres,apellidos', 'estados.usuario:id,nombres,apellidos', 'calificacion',
            'mensajes.lecturas.usuario:id,nombres,apellidos,es_superadmin']);

        // Incluye a quienes ya salieron del equipo para que sus mensajes conserven su rol.
        $tipos = $proyecto->integrantes()->withTrashed()->orderBy('id')->pluck('tipo', 'user_id');
        $abierto = $this->cicloAbierto($entregable);

        // Archivos entregados, agrupados por nombre con todas sus versiones.
        $archivos = $entregable->mensajes->flatMap(fn ($m) => $m->adjuntos)
            ->groupBy(fn ($a) => mb_strtolower($a->nombre_original))
            ->map(fn ($grupo) => [
                'nombre' => $grupo->last()->nombre_original,
                'versiones' => $grupo->sortByDesc('version')->map(fn ($a) => $a->resumen())->values(),
            ])->values();

        // Lo que no habia leido quien abre el hilo se marca "Nuevo" y queda leido desde ahora.
        $fotos = PerfilesUsuario::fotos($entregable->mensajes->pluck('user_id'));
        $leidosAntes = $entregable->mensajes->filter(fn ($m) => $m->lecturas->contains('user_id', $usuario->id))->pluck('id')->flip();
        $this->marcarLeidos($entregable, $usuario);

        return response()->json([
            ...$this->formatoListado($entregable),
            'instrucciones' => $entregable->instrucciones,
            'creado_por' => $entregable->created_by ? User::withTrashed()->find($entregable->created_by)?->nombre_completo : null,
            'created_at' => $entregable->created_at?->format('Y-m-d H:i:s'),
            'completado_at' => $entregable->completado_at?->format('Y-m-d H:i:s'),
            'de_plantilla' => $entregable->fase_entregable_base_id !== null,
            'asignados_ids' => $entregable->asignados->pluck('id')->values(),
            'rubrica' => $entregable->rubrica ? $this->formatoRubrica($entregable->rubrica) : null,
            'proyecto_tiene_rubrica' => $proyecto->rubrica_id !== null,
            'calificacion' => $entregable->estado === 'completado' ? $entregable->calificacion?->resumen() : null,
            'ciclo_abierto' => $abierto,
            'mensajes' => $entregable->mensajes->map(fn (EntregableMensaje $m) => [
                'id' => $m->id,
                'parent_id' => $m->parent_id,
                'autor' => $m->autor?->nombre_completo,
                'autor_id' => $m->user_id,
                'autor_foto_id' => $fotos[$m->user_id] ?? null,
                'autor_rol' => $tipos[$m->user_id] ?? 'administrador',
                'contenido' => $m->contenido,
                'estado_resultante' => $m->estado_resultante,
                'estado_resultante_nombre' => $m->estado_resultante ? (Entregable::ESTADOS[$m->estado_resultante] ?? null) : null,
                'fecha' => $m->created_at?->format('Y-m-d H:i:s'),
                'adjuntos' => $m->adjuntos->map(fn ($a) => $a->resumen())->values(),
                'nuevo' => $m->user_id !== $usuario->id && ! isset($leidosAntes[$m->id]),
                // Quien leyo el mensaje: solo se informa a su autor (sin superadministradores para los demas).
                'leido_por' => $m->user_id === $usuario->id
                    ? $m->lecturas->filter(fn ($l) => $l->user_id !== $m->user_id && ($usuario->es_superadmin || ! $l->usuario?->es_superadmin))
                        ->map(fn ($l) => ['nombre' => $l->usuario?->nombre_completo, 'fecha' => $l->leido_at?->format('Y-m-d H:i:s')])->values()
                    : null,
            ])->values(),
            'estados' => $entregable->estados->map(fn ($e) => [
                'anterior' => Entregable::ESTADOS[$e->estado_anterior] ?? $e->estado_anterior,
                'nuevo' => Entregable::ESTADOS[$e->estado_nuevo] ?? $e->estado_nuevo,
                'estado_nuevo' => $e->estado_nuevo,
                'usuario' => $e->usuario?->nombre_completo ?? 'Sistema',
                'comentario' => $e->comentario,
                'fecha' => $e->created_at?->format('Y-m-d H:i:s'),
            ])->values(),
            'archivos' => $archivos,
            'consultores' => $proyecto->integrantes()->where('tipo', 'consultor')->with('usuario:id,nombres,apellidos')->get()
                ->map(fn ($i) => ['id' => $i->user_id, 'nombre' => $i->usuario?->nombre_completo])->values(),
            'tipos_entregable' => $this->tiposEntregable(),
            'permisos' => $this->permisos($entregable, $ctx, $usuario, $abierto),
        ]);
    }

    public function store(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = $this->contexto($proyecto, $usuario);
        $this->exigirGestion($ctx);
        $this->exigirEjecucion($proyecto);

        $datos = $this->validarEntregable($request, $proyecto);
        $fase = ProyectoFase::findOrFail($datos['proyecto_fase_id']);
        $this->validarUnicos(Entregable::class, ['titulo' => [
            'condiciones' => ['proyecto_fase_id' => $fase->id, 'ciclo' => $fase->ciclo_actual, 'tipo' => 'entregable', 'titulo' => $datos['titulo']],
            'nombre' => 'título en esta fase',
        ]], 'entregables', 'un entregable');

        $entregable = DB::transaction(function () use ($datos, $proyecto, $fase) {
            $entregable = Entregable::create([
                'proyecto_id' => $proyecto->id,
                'proyecto_fase_id' => $fase->id,
                'ciclo' => $fase->ciclo_actual,
                'tipo' => 'entregable',
                'titulo' => $datos['titulo'],
                'tipo_entregable_id' => $datos['tipo_entregable_id'] ?? null,
                'instrucciones' => $datos['instrucciones'],
                'fecha_limite' => $datos['fecha_limite'],
                'obligatorio' => $datos['obligatorio'],
                'requiere_conformidad' => ModulosOpcionales::activo('contraparte') && ($datos['requiere_conformidad'] ?? false),
                'rubrica_id' => $datos['calificable'] ? $proyecto->rubrica_id : null,
                'estado' => 'pendiente',
            ]);
            RelacionLogica::sincronizar($entregable->asignados(), $datos['asignados']);
            AvanceProyecto::recalcular($proyecto);

            return $entregable;
        });

        Notificador::enviar($datos['asignados'], 'entregable_asignado', 'Nuevo entregable: "'.$entregable->titulo.'"',
            'Fecha límite: '.$entregable->fecha_limite?->format('d/m/Y'), '/entregables/'.$entregable->id, $proyecto);

        return response()->json(['message' => 'Entregable "'.$entregable->titulo.'" creado y asignado.', 'entregable' => ['id' => $entregable->id]], 201);
    }

    public function update(Request $request, Entregable $entregable): JsonResponse
    {
        $usuario = $request->user();
        $this->verificarAcceso($entregable, $usuario);
        $proyecto = $entregable->proyecto;
        $this->exigirGestion($this->contexto($proyecto, $usuario));
        $this->exigirEjecucion($proyecto);
        $this->exigirCicloAbierto($entregable);

        if ($entregable->esConsulta()) {
            $datos = $request->validate(['titulo' => ['required', 'string', 'min:5', 'max:200']], [], ['titulo' => 'asunto']);
            $entregable->update($datos);

            return response()->json(['message' => 'Consulta actualizada.']);
        }

        $datos = $this->validarEntregable($request, $proyecto, $entregable);
        $this->validarUnicos(Entregable::class, ['titulo' => [
            'condiciones' => ['proyecto_fase_id' => $entregable->proyecto_fase_id, 'ciclo' => $entregable->ciclo, 'tipo' => 'entregable', 'titulo' => $datos['titulo']],
            'nombre' => 'título en esta fase',
        ]], 'entregables', 'un entregable', $entregable->id);

        $previos = $entregable->asignados()->pluck('users.id')->all();
        DB::transaction(function () use ($entregable, $datos, $proyecto) {
            $entregable->update([
                'titulo' => $datos['titulo'],
                'tipo_entregable_id' => $datos['tipo_entregable_id'] ?? null,
                'instrucciones' => $datos['instrucciones'],
                'fecha_limite' => $datos['fecha_limite'],
                'obligatorio' => $datos['obligatorio'],
                // Con el modulo apagado la marca se conserva tal como estaba.
                'requiere_conformidad' => ModulosOpcionales::activo('contraparte') ? (bool) ($datos['requiere_conformidad'] ?? false) : $entregable->requiere_conformidad,
                // Ya calificado: la rubrica no cambia.
                'rubrica_id' => $entregable->estado === 'completado' ? $entregable->rubrica_id : ($datos['calificable'] ? ($entregable->rubrica_id ?? $proyecto->rubrica_id) : null),
            ]);
            RelacionLogica::sincronizar($entregable->asignados(), $datos['asignados']);
            AvanceProyecto::recalcular($proyecto);
        });
        Notificador::enviar(array_diff($datos['asignados'], $previos), 'entregable_asignado', 'Le asignaron el entregable "'.$entregable->titulo.'"',
            'Fecha límite: '.$entregable->fresh()->fecha_limite?->format('d/m/Y'), '/entregables/'.$entregable->id, $proyecto);

        return response()->json(['message' => 'Entregable actualizado.']);
    }

    public function destroy(Request $request, Entregable $entregable): JsonResponse
    {
        $usuario = $request->user();
        $this->verificarAcceso($entregable, $usuario);
        $proyecto = $entregable->proyecto;
        $this->exigirGestion($this->contexto($proyecto, $usuario));
        $this->exigirEjecucion($proyecto);
        $this->exigirCicloAbierto($entregable);

        if ($entregable->fase_entregable_base_id) {
            abort(422, 'Este entregable viene de la plantilla de la fase y no se puede eliminar. Si no aplica, edítelo y márquelo como no obligatorio.');
        }
        if ($entregable->estado === 'completado') {
            abort(422, 'El entregable ya está completado y calificado; no se puede eliminar.');
        }

        $entregable->delete();
        AvanceProyecto::recalcular($proyecto);

        return response()->json(['message' => ($entregable->esConsulta() ? 'La consulta' : 'El entregable').' se envió a la Papelera.']);
    }

    /** Nueva consulta: un hilo libre dentro del proyecto (no cuenta para el avance). */
    public function storeConsulta(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = $this->contexto($proyecto, $usuario);
        if (! $ctx['es_jefe'] && ! $ctx['es_consultor']) {
            abort(403, 'Solo el equipo del proyecto puede abrir consultas.');
        }
        $this->exigirEjecucion($proyecto);

        $datos = $request->validate([
            'titulo' => ['required', 'string', 'min:5', 'max:200'],
            'contenido' => ['required', 'string', 'max:3000000'],
            ...$this->reglasAdjuntos(),
        ], $this->mensajesAdjuntos(), ['titulo' => 'asunto', 'contenido' => 'mensaje']);
        $contenido = $this->contenidoLimpio($datos['contenido'], $request);

        $fase = $proyecto->fases()->activa()->first() ?? $proyecto->fases()->orderByDesc('orden')->first();

        $consulta = DB::transaction(function () use ($proyecto, $fase, $datos, $contenido, $usuario, $request) {
            $consulta = Entregable::create([
                'proyecto_id' => $proyecto->id,
                'proyecto_fase_id' => $fase->id,
                'ciclo' => $fase->ciclo_actual,
                'tipo' => 'consulta',
                'titulo' => $datos['titulo'],
                'obligatorio' => false,
                'estado' => 'pendiente',
            ]);
            $this->crearMensaje($consulta, $usuario, $contenido, null, null, $request);

            return $consulta;
        });

        Notificador::enviar(Notificador::equipo($proyecto), 'consulta_nueva', $usuario->nombre_completo.' abrió la consulta "'.$consulta->titulo.'"',
            HtmlSeguro::texto($contenido) ?: null, '/entregables/'.$consulta->id, $proyecto);

        return response()->json(['message' => 'Consulta enviada al equipo del proyecto.', 'entregable' => ['id' => $consulta->id]], 201);
    }

    /**
     * Mensaje en el hilo. accion:
     *  - entregar (consultor): pasa el entregable a "En revision".
     *  - observar (jefe): lo devuelve como "Observado"; el mensaje es la observacion.
     */
    public function mensaje(Request $request, Entregable $entregable): JsonResponse
    {
        $usuario = $request->user();
        $this->verificarAcceso($entregable, $usuario);
        $proyecto = $entregable->proyecto;
        $ctx = $this->contexto($proyecto, $usuario);
        $this->exigirEjecucion($proyecto);
        $this->exigirCicloAbierto($entregable);

        if (! $ctx['es_jefe'] && ! $ctx['es_consultor']) {
            abort(403, 'Solo el equipo del proyecto participa en el hilo.');
        }
        if ($entregable->estado === 'completado') {
            abort(422, $entregable->esConsulta()
                ? 'La consulta está cerrada. Pida al '.mb_strtolower(etiqueta('rol.jefe')).' que la reabra si necesita continuar.'
                : 'El entregable ya está completado. El '.mb_strtolower(etiqueta('rol.jefe')).' puede reabrirlo si hace falta un cambio.');
        }

        $datos = $request->validate([
            'contenido' => ['nullable', 'string', 'max:3000000'],
            'parent_id' => ['nullable', 'integer', Rule::exists('entregable_mensajes', 'id')->where('entregable_id', $entregable->id)->whereNull('deleted_at')],
            'accion' => ['nullable', Rule::in(['entregar', 'observar'])],
            ...$this->reglasAdjuntos(),
        ], [
            ...$this->mensajesAdjuntos(),
            'parent_id.exists' => 'El mensaje al que responde no pertenece a este hilo.',
        ], ['contenido' => 'mensaje']);

        $accion = $entregable->esConsulta() ? null : ($datos['accion'] ?? null);
        if ($accion === 'entregar' && ! $ctx['es_consultor']) {
            abort(403, 'Solo un '.mb_strtolower(etiqueta('rol.consultor')).' asignado puede entregar para revisión.');
        }
        if ($accion === 'observar' && ! $ctx['es_jefe']) {
            abort(403, 'Solo el '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto puede observar un entregable.');
        }
        if ($accion === 'observar') {
            RolProyecto::exigirSinConflicto($entregable->proyecto, $usuario);
        }
        if ($accion === 'entregar' && $entregable->estado === 'revision') {
            $accion = null; // Ya esta en revision: solo se agrega el mensaje.
        }

        $contenido = HtmlSeguro::limpiar($datos['contenido'] ?? '');
        $tieneAdjuntos = count($request->file('adjuntos', [])) > 0;
        if (HtmlSeguro::estaVacio($contenido) && ! $tieneAdjuntos) {
            throw ValidationException::withMessages(['contenido' => 'Escriba un mensaje o adjunte al menos un archivo.']);
        }
        if ($accion === 'observar' && HtmlSeguro::estaVacio($contenido)) {
            throw ValidationException::withMessages(['contenido' => 'Escriba la observación para que el '.mb_strtolower(etiqueta('rol.consultor')).' sepa qué corregir.']);
        }
        if ($accion === 'entregar' && ! $tieneAdjuntos && ! $entregable->mensajes()->whereHas('adjuntos')->exists()) {
            throw ValidationException::withMessages(['adjuntos' => 'Para entregar, adjunte al menos un archivo.']);
        }

        $nuevoEstado = match ($accion) {
            'entregar' => 'revision',
            'observar' => 'observado',
            default => null,
        };

        $mensaje = DB::transaction(function () use ($entregable, $usuario, $contenido, $datos, $nuevoEstado, $request) {
            $mensaje = $this->crearMensaje($entregable, $usuario, $contenido, $datos['parent_id'] ?? null, $nuevoEstado, $request);
            if ($nuevoEstado) {
                FlujoEntregables::cambiarEstado($entregable, $nuevoEstado, $usuario, $mensaje->id, HtmlSeguro::texto($contenido) ?: null);
            }

            return $mensaje;
        });

        // Un mensaje sin cambio de estado avisa a los demas participantes del hilo.
        if (! $nuevoEstado) {
            $destino = $entregable->esConsulta()
                ? Notificador::equipo($proyecto)
                : Notificador::equipo($proyecto, 'jefe')->merge($entregable->asignados()->pluck('users.id'));
            Notificador::enviar($destino, 'mensaje_hilo', $usuario->nombre_completo.' escribió en "'.$entregable->titulo.'"',
                HtmlSeguro::texto($contenido) ?: 'Adjuntó archivos.', '/entregables/'.$entregable->id, $proyecto);
        }

        return response()->json([
            'message' => match ($nuevoEstado) {
                'revision' => 'Entregado. El '.mb_strtolower(etiqueta('rol.jefe')).' ya puede revisarlo.',
                'observado' => 'Observación enviada. El entregable quedó como "Observado".',
                default => 'Mensaje enviado.',
            },
            'mensaje_id' => $mensaje->id,
        ], 201);
    }

    /** El jefe completa (y califica, si tiene rubrica) un entregable, o cierra una consulta. */
    public function completar(Request $request, Entregable $entregable): JsonResponse
    {
        $usuario = $request->user();
        $this->verificarAcceso($entregable, $usuario);
        $proyecto = $entregable->proyecto;
        $ctx = $this->contexto($proyecto, $usuario);
        $this->exigirEjecucion($proyecto);
        $this->exigirCicloAbierto($entregable);

        if ($entregable->estado === 'completado') {
            abort(422, $entregable->esConsulta() ? 'La consulta ya está cerrada.' : 'El entregable ya está completado.');
        }
        if (! $entregable->esConsulta()) {
            RolProyecto::exigirSinConflicto($proyecto, $usuario);
        }

        if ($entregable->esConsulta()) {
            $esAutor = $entregable->mensajes()->orderBy('id')->value('user_id') === $usuario->id;
            if (! $ctx['es_jefe'] && ! $esAutor) {
                abort(403, 'Solo el '.mb_strtolower(etiqueta('rol.jefe')).' o quien abrió la consulta puede cerrarla.');
            }
            FlujoEntregables::cambiarEstado($entregable, 'completado', $usuario, null, 'Consulta cerrada');

            return response()->json(['message' => 'Consulta cerrada.']);
        }

        if (! $ctx['es_jefe']) {
            abort(403, 'Solo el '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto puede completar y calificar un entregable.');
        }
        if ($entregable->estado === 'pendiente') {
            abort(422, 'El entregable aún no fue entregado. Espere a que el '.mb_strtolower(etiqueta('rol.consultor')).' lo entregue para revisión.');
        }

        $datos = $request->validate([
            'notas' => ['nullable', 'array'],
            'comentario' => ['nullable', 'string', 'max:2000'],
        ], [], ['comentario' => 'comentario']);

        DB::transaction(function () use ($entregable, $datos, $usuario) {
            if ($entregable->rubrica_id) {
                $rubrica = $entregable->rubrica()->with(['criterios', 'niveles'])->first();
                $calificacion = Calificador::calificar($entregable, $rubrica, $datos['notas'] ?? [], $datos['comentario'] ?? null, $usuario);
                $entregable->forceFill(['nota' => $calificacion->nota_final])->saveQuietly();
            }
            FlujoEntregables::cambiarEstado($entregable, 'completado', $usuario, null, $datos['comentario'] ?? null);
        });

        return response()->json([
            'message' => $entregable->rubrica_id
                ? 'Entregable completado con nota '.number_format((float) $entregable->nota, 2).'.'
                : 'Entregable completado.',
        ]);
    }

    /** El jefe reabre un entregable completado (vuelve a "Observado") o una consulta cerrada. */
    public function reabrir(Request $request, Entregable $entregable): JsonResponse
    {
        $usuario = $request->user();
        $this->verificarAcceso($entregable, $usuario);
        $proyecto = $entregable->proyecto;
        $ctx = $this->contexto($proyecto, $usuario);
        $this->exigirEjecucion($proyecto);
        $this->exigirCicloAbierto($entregable);

        if (! $ctx['es_jefe']) {
            abort(403, 'Solo el '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto puede reabrir.');
        }
        if ($entregable->estado !== 'completado') {
            abort(422, 'Solo se reabre lo que está completado o cerrado.');
        }

        $datos = $request->validate(['motivo' => ['required', 'string', 'min:5', 'max:500']],
            ['motivo.required' => 'Indique el motivo de la reapertura.'], ['motivo' => 'motivo']);

        $nuevo = $entregable->esConsulta() ? 'pendiente' : 'observado';
        FlujoEntregables::cambiarEstado($entregable, $nuevo, $usuario, null, 'Reabierto: '.$datos['motivo']);

        return response()->json(['message' => $entregable->esConsulta() ? 'Consulta reabierta.' : 'Entregable reabierto: quedó como "Observado" y sin nota.']);
    }

    public function descargarAdjunto(Request $request, Entregable $entregable, Archivo $archivo): BinaryFileResponse
    {
        $this->verificarAcceso($entregable, $request->user());
        $mensaje = $archivo->archivable_type === EntregableMensaje::class ? EntregableMensaje::find($archivo->archivable_id) : null;
        if (! $mensaje || $mensaje->entregable_id !== $entregable->id || $archivo->categoria !== 'adjunto') {
            abort(404, 'El archivo no pertenece a este entregable.');
        }

        $base = pathinfo($archivo->nombre_original, PATHINFO_FILENAME);

        return Archivos::descargar($archivo, $base.' - '.$entregable->proyecto->codigo.' - v'.$archivo->version);
    }

    // ------------------------------------------------------------------

    /**
     * Entregables que el usuario puede ver: los de sus proyectos; el consultor,
     * solo los que tiene asignados y las consultas.
     */
    private function alcance(User $usuario): Builder
    {
        $consulta = Entregable::query()
            ->whereIn('proyecto_id', AccesoProyectos::filtrar(Proyecto::query(), $usuario)->select('proyectos.id'));

        if ($this->rolBandeja($usuario) === 'consultor') {
            $consulta->where(fn ($q) => $q->where('tipo', 'consulta')
                ->orWhereHas('asignados', fn ($a) => $a->where('users.id', $usuario->id)));
        }

        return $consulta;
    }

    /** Lo que espera una accion de quien consulta. */
    private function porAtender(Builder $consulta, User $usuario): Builder
    {
        $ultimoAutor = '(SELECT m.user_id FROM entregable_mensajes m WHERE m.entregable_id = entregables.id ORDER BY m.id DESC LIMIT 1)';
        $consultaSinResponder = fn ($q) => $q->where('tipo', 'consulta')->where('estado', '!=', 'completado')
            ->whereRaw("COALESCE({$ultimoAutor}, 0) <> ?", [$usuario->id]);

        return match ($this->rolBandeja($usuario)) {
            'jefe' => $consulta->where(fn ($q) => $q->where(fn ($e) => $e->where('tipo', 'entregable')->where('estado', 'revision'))->orWhere($consultaSinResponder)),
            'consultor' => $consulta->where(fn ($q) => $q->where(fn ($e) => $e->where('tipo', 'entregable')->whereIn('estado', ['pendiente', 'observado']))->orWhere($consultaSinResponder)),
            default => $consulta->where('tipo', 'entregable')->where('estado', '!=', 'completado'),
        };
    }

    private function rolBandeja(User $usuario): string
    {
        if (AccesoProyectos::veTodos($usuario)) {
            return 'administrador';
        }

        return $usuario->rolActivo()?->slug === 'jefe' ? 'jefe' : 'consultor';
    }

    private function contexto(Proyecto $proyecto, User $usuario): array
    {
        return RolProyecto::contexto($proyecto, $usuario, 'entregables');
    }

    private function verificarAcceso(Entregable $entregable, User $usuario): void
    {
        if (! $this->alcance($usuario)->whereKey($entregable->id)->exists()) {
            abort(404, 'El entregable no existe o no está asignado a usted.');
        }
    }

    private function exigirGestion(array $ctx): void
    {
        if (! $ctx['gestiona']) {
            abort(403, 'Solo el administrador o un '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto puede gestionar sus entregables.');
        }
    }

    private function exigirEjecucion(Proyecto $proyecto): void
    {
        if ($proyecto->estado !== 'en_ejecucion') {
            abort(422, 'El proyecto está "'.(Proyecto::ESTADOS[$proyecto->estado] ?? $proyecto->estado).'": sus entregables solo se pueden consultar.');
        }
    }

    /** El ciclo esta abierto si la fase no esta aprobada y el entregable es del ciclo vigente. */
    private function cicloAbierto(Entregable $entregable): bool
    {
        $fase = $entregable->fase;

        return $fase && $fase->estado !== 'aprobada' && $entregable->ciclo === $fase->ciclo_actual;
    }

    private function exigirCicloAbierto(Entregable $entregable): void
    {
        if (! $this->cicloAbierto($entregable)) {
            abort(422, $entregable->fase?->estado === 'aprobada'
                ? 'La fase "'.$entregable->fase->nombre.'" ya fue aprobada; sus entregables solo se pueden consultar.'
                : 'Este entregable es de un ciclo anterior de la fase (antes de su reapertura); solo se puede consultar.');
        }
    }

    private function permisos(Entregable $e, array $ctx, User $usuario, bool $abierto): array
    {
        $activo = $e->proyecto->estado === 'en_ejecucion' && $abierto;
        $abiertoEstado = $e->estado !== 'completado';
        $equipo = $ctx['es_jefe'] || $ctx['es_consultor'];
        $esAutorConsulta = $e->esConsulta() && $e->mensajes->first()?->user_id === $usuario->id;

        return [
            'responder' => $activo && $abiertoEstado && $equipo,
            'entregar' => $activo && $abiertoEstado && ! $e->esConsulta() && $ctx['es_consultor'] && $e->estado !== 'revision',
            'observar' => $activo && ! $e->esConsulta() && $ctx['es_jefe'] && in_array($e->estado, ['revision', 'observado'], true),
            'completar' => $activo && $abiertoEstado && ($e->esConsulta() ? ($ctx['es_jefe'] || $esAutorConsulta) : ($ctx['es_jefe'] && $e->estado !== 'pendiente')),
            'reabrir' => $activo && ! $abiertoEstado && $ctx['es_jefe'],
            'editar' => $activo && $ctx['gestiona'],
            'eliminar' => $activo && $ctx['gestiona'] && ! $e->fase_entregable_base_id && $abiertoEstado,
            'rol' => $ctx['rol'],
        ];
    }

    private function validarEntregable(Request $request, Proyecto $proyecto, ?Entregable $entregable = null): array
    {
        $consultores = $proyecto->integrantes()->where('tipo', 'consultor')->pluck('user_id')->all();
        $tipos = Catalogo::where('codigo', 'tipos_entregable')->value('id');

        $datos = $request->validate([
            'titulo' => ['required', 'string', 'min:5', 'max:200'],
            'proyecto_fase_id' => [$entregable ? 'nullable' : 'required', 'integer'],
            'tipo_entregable_id' => ['nullable', 'integer', Rule::exists('catalogo_items', 'id')->where('catalogo_id', $tipos)->whereNull('deleted_at')],
            'instrucciones' => ['nullable', 'string', 'max:3000000'],
            'fecha_limite' => ['required', 'date'],
            'obligatorio' => ['required', 'boolean'],
            'requiere_conformidad' => ['nullable', 'boolean'],
            'calificable' => ['required', 'boolean'],
            'asignados' => ['required', 'array', 'min:1'],
            'asignados.*' => ['integer', Rule::in($consultores)],
        ], [
            'asignados.required' => 'Asigne al menos un '.mb_strtolower(etiqueta('rol.consultor')).'.',
            'asignados.min' => 'Asigne al menos un '.mb_strtolower(etiqueta('rol.consultor')).'.',
            'asignados.*.in' => 'Solo puede asignar '.mb_strtolower(etiqueta('rol.consultor', 'plural')).' del equipo del proyecto.',
            'tipo_entregable_id.exists' => 'El tipo de entregable no existe o fue eliminado.',
        ], [
            'titulo' => 'título', 'fecha_limite' => 'fecha límite', 'instrucciones' => 'instrucciones',
        ]);

        if (! $entregable) {
            $fase = $proyecto->fases()->whereKey($datos['proyecto_fase_id'])->first();
            if (! $fase) {
                throw ValidationException::withMessages(['proyecto_fase_id' => 'La fase no pertenece a este proyecto.']);
            }
            if ($fase->estado === 'aprobada') {
                throw ValidationException::withMessages(['proyecto_fase_id' => 'La fase "'.$fase->nombre.'" ya fue aprobada; elija una fase en curso o pendiente.']);
            }
        }

        if ($datos['calificable'] && ! $proyecto->rubrica_id && ! $entregable?->rubrica_id) {
            throw ValidationException::withMessages(['calificable' => 'El proyecto no tiene rúbrica; el entregable no se puede calificar.']);
        }

        $datos['instrucciones'] = HtmlSeguro::limpiar($datos['instrucciones'] ?? '');
        if (HtmlSeguro::estaVacio($datos['instrucciones'])) {
            $datos['instrucciones'] = null;
        }
        $datos['asignados'] = array_values(array_unique($datos['asignados']));

        return $datos;
    }

    private function contenidoLimpio(string $html, Request $request): string
    {
        $limpio = HtmlSeguro::limpiar($html);
        if (HtmlSeguro::estaVacio($limpio) && ! count($request->file('adjuntos', []))) {
            throw ValidationException::withMessages(['contenido' => 'Escriba el mensaje de la consulta.']);
        }

        return $limpio;
    }

    /** Guarda el mensaje y sus adjuntos. Un archivo con el mismo nombre que uno anterior es su nueva version. */
    private function crearMensaje(Entregable $entregable, User $usuario, string $contenido, ?int $parentId, ?string $estado, Request $request): EntregableMensaje
    {
        $mensaje = EntregableMensaje::create([
            'entregable_id' => $entregable->id,
            'user_id' => $usuario->id,
            'parent_id' => $parentId,
            'contenido' => $contenido,
            'estado_resultante' => $estado,
        ]);

        $nombres = [];
        foreach ($request->file('adjuntos', []) as $archivo) {
            $version = (int) Archivo::withTrashed()->where('archivable_type', EntregableMensaje::class)
                ->whereIn('archivable_id', EntregableMensaje::where('entregable_id', $entregable->id)->select('id'))
                ->where('categoria', 'adjunto')
                ->whereRaw('LOWER(nombre_original) = ?', [mb_strtolower(mb_substr($archivo->getClientOriginalName(), 0, 255))])
                ->max('version') + 1;
            $guardado = Archivos::guardar($archivo, $mensaje, 'adjunto', "proyectos/{$entregable->proyecto_id}/entregables/{$entregable->id}", $version);
            $nombres[] = $guardado->nombre_original.($version > 1 ? ' (v'.$version.')' : '');
        }

        Actividad::registrar('entregables', 'mensaje',
            'Escribió en "'.$entregable->titulo.'" ('.($entregable->proyecto?->codigo ?? '').')'.($nombres ? '. Adjuntos: '.implode(', ', $nombres) : ''),
            $entregable);

        return $mensaje;
    }

    private function reglasAdjuntos(): array
    {
        return [
            'adjuntos' => ['nullable', 'array', 'max:10'],
            'adjuntos.*' => ['bail', 'file', 'mimes:'.self::EXTENSIONES, 'max:25600'],
        ];
    }

    private function mensajesAdjuntos(): array
    {
        return [
            'adjuntos.max' => 'Puede adjuntar hasta 10 archivos por mensaje.',
            'adjuntos.*.uploaded' => 'El servidor rechazó un archivo: supera el tamaño máximo que acepta ('.Archivos::limiteServidor().').',
            'adjuntos.*.file' => 'Uno de los adjuntos no se recibió bien. Puede que supere el tamaño que acepta el servidor ('.Archivos::limiteServidor().').',
            'adjuntos.*.mimes' => 'Tipo de archivo no permitido. Use PDF, Word, Excel, PowerPoint, ZIP, RAR, TXT, CSV o imagen (JPG, PNG).',
            'adjuntos.*.max' => 'Cada archivo puede pesar hasta 25 MB.',
        ];
    }

    private function tiposEntregable()
    {
        return Catalogo::where('codigo', 'tipos_entregable')->first()?->items()->where('activo', true)->orderBy('orden')->orderBy('nombre')
            ->get(['id', 'nombre']) ?? [];
    }

    private function formatoRubrica($rubrica): array
    {
        return [
            'id' => $rubrica->id,
            'nombre' => $rubrica->nombre,
            'escala_min' => $rubrica->escala_min,
            'escala_max' => $rubrica->escala_max,
            'criterios' => $rubrica->criterios->map(fn ($c) => ['id' => $c->id, 'nombre' => $c->nombre, 'descripcion' => $c->descripcion, 'peso' => (float) $c->peso])->values(),
            'niveles' => $rubrica->niveles->map(fn ($n) => ['nombre' => $n->nombre, 'nota_min' => (float) $n->nota_min, 'nota_max' => (float) $n->nota_max])->values(),
        ];
    }

    private function formatoListado(Entregable $e, bool $conProyecto = true): array
    {
        $hoy = now()->startOfDay();

        return [
            'id' => $e->id,
            'tipo' => $e->tipo,
            'titulo' => $e->titulo,
            'tipo_entregable_id' => $e->tipo_entregable_id,
            'tipo_entregable' => $e->tipoEntregable?->nombre,
            ...($conProyecto ? [
                'proyecto' => $e->proyecto ? ['id' => $e->proyecto->id, 'codigo' => $e->proyecto->codigo, 'titulo' => $e->proyecto->titulo, 'estado' => $e->proyecto->estado] : null,
                'fase' => $e->fase ? ['id' => $e->fase->id, 'orden' => $e->fase->orden, 'nombre' => $e->fase->nombre, 'ciclo_actual' => $e->fase->ciclo_actual] : null,
            ] : []),
            'proyecto_fase_id' => $e->proyecto_fase_id,
            'ciclo' => $e->ciclo,
            'estado' => $e->estado,
            'estado_nombre' => $e->esConsulta() ? ($e->estado === 'completado' ? 'Cerrada' : 'Abierta') : (Entregable::ESTADOS[$e->estado] ?? $e->estado),
            'fecha_limite' => $e->fecha_limite?->format('Y-m-d'),
            'dias_restantes' => $e->fecha_limite && $e->estado !== 'completado' ? (int) $hoy->diffInDays($e->fecha_limite, false) : null,
            'vencido' => ! $e->esConsulta() && $e->vencido(),
            'obligatorio' => $e->obligatorio,
            'requiere_conformidad' => $e->requiere_conformidad,
            'conformidad_estado' => $e->conformidad_estado,
            'calificable' => $e->rubrica_id !== null,
            'nota' => $e->nota,
            'asignados' => $e->asignados->map(fn ($u) => $u->nombre_completo)->values(),
            'mensajes' => $e->mensajes_count ?? null,
            'sin_leer' => (int) ($e->sin_leer ?? 0),
            'ultimo_mensaje_at' => $e->mensajes_max_created_at ?? null,
        ];
    }

    /** Mensajes de otras personas que el usuario aun no leyo (para withCount). */
    private function sinLeer(User $usuario): \Closure
    {
        return fn ($q) => $q->where('user_id', '!=', $usuario->id)
            ->whereDoesntHave('lecturas', fn ($l) => $l->where('user_id', $usuario->id));
    }

    /** Marca como leidos los mensajes de otras personas del hilo. Una sola fila por mensaje y persona. */
    private function marcarLeidos(Entregable $entregable, User $usuario): void
    {
        $ids = $entregable->mensajes->where('user_id', '!=', $usuario->id)
            ->reject(fn ($m) => $m->lecturas->contains('user_id', $usuario->id))->pluck('id');
        if ($ids->isEmpty()) {
            return;
        }
        $ahora = now();
        EntregableMensajeLectura::insertOrIgnore($ids->map(fn ($id) => [
            'mensaje_id' => $id, 'user_id' => $usuario->id, 'leido_at' => $ahora, 'created_at' => $ahora, 'updated_at' => $ahora,
        ])->all());
    }
}
