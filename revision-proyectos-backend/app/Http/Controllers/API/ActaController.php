<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Acta;
use App\Models\ActaAcuerdo;
use App\Models\ActaParticipante;
use App\Models\Archivo;
use App\Models\CronogramaActividad;
use App\Models\EntidadContacto;
use App\Models\Proyecto;
use App\Models\ProyectoIntegrante;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Actividad;
use App\Services\Archivos;
use App\Services\Configuracion;
use App\Services\EquipoProyecto;
use App\Services\HtmlSeguro;
use App\Services\ModulosOpcionales;
use App\Services\Notificador;
use App\Services\Personalizacion;
use App\Services\RolProyecto;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Actas de reunion de monitoreo.
 *  - Administrador y jefe: registran, editan y eliminan actas; marcan a mano
 *    la lectura de cada participante y si un acuerdo se cumplio.
 *  - Consultor: consulta y descarga las actas de sus proyectos.
 */
class ActaController extends Controller
{
    /** Fotos por visita de campo. */
    private const MAX_FOTOS = 10;

    /** Actas de todos los proyectos que la persona puede ver. */
    public function index(Request $request): JsonResponse
    {
        $usuario = $request->user();
        $porPagina = min(max((int) $request->input('por_pagina', 15), 5), 100);

        $pagina = Acta::with(['proyecto:id,codigo,titulo', 'participantes:id,acta_id,nombre,lectura_at'])->withCount(['acuerdos', 'fotos'])
            ->whereIn('proyecto_id', AccesoProyectos::filtrar(Proyecto::query(), $usuario)->select('proyectos.id'))
            ->when($request->filled('proyecto_id'), fn ($q) => $q->where('proyecto_id', $request->integer('proyecto_id')))
            ->when(in_array($request->input('tipo'), array_keys(Acta::TIPOS), true), fn ($q) => $q->where('tipo', $request->input('tipo')))
            ->when($request->filled('desde'), fn ($q) => $q->whereDate('fecha', '>=', $request->input('desde')))
            ->when($request->filled('hasta'), fn ($q) => $q->whereDate('fecha', '<=', $request->input('hasta')))
            ->when($request->input('lectura') === 'pendiente', fn ($q) => $q->whereHas('participantes', fn ($p) => $p->whereNull('lectura_at')))
            ->when($request->filled('q'), function ($q) use ($request) {
                $texto = '%'.trim($request->input('q')).'%';
                $q->where(fn ($w) => $w->where('codigo', 'like', $texto)->orWhere('lugar', 'like', $texto)
                    ->orWhereHas('proyecto', fn ($p) => $p->where('codigo', 'like', $texto)->orWhere('titulo', 'like', $texto)));
            })
            ->orderByDesc('fecha')->orderByDesc('id')
            ->paginate($porPagina);
        $pagina->getCollection()->transform(fn (Acta $a) => $this->formatoListado($a, true));

        // Quien gestiona actas: el administrador con "editar" o un jefe del proyecto.
        $adminEditor = AccesoProyectos::veTodos($usuario) && $usuario->puede('actas', 'editar');
        $comoJefe = $adminEditor ? [] : ProyectoIntegrante::where('user_id', $usuario->id)->where('tipo', 'jefe')->pluck('proyecto_id')->flip();

        return response()->json([
            ...$pagina->toArray(),
            'visitas_activo' => ModulosOpcionales::activo('visitas'),
            'proyectos' => AccesoProyectos::filtrar(Proyecto::query(), $usuario)->whereIn('estado', ['en_ejecucion', 'suspendido', 'culminado'])
                ->orderByDesc('id')->get(['id', 'codigo', 'titulo', 'estado'])->map(fn ($p) => [
                    'id' => $p->id, 'nombre' => $p->codigo.' - '.$p->titulo,
                    'puede_registrar' => ($adminEditor || isset($comoJefe[$p->id])) && in_array($p->estado, ['en_ejecucion', 'suspendido'], true),
                ]),
        ]);
    }

    /** Actas de un proyecto, con las listas para el formulario. */
    public function porProyecto(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);

        $actas = $proyecto->actas()->with('participantes:id,acta_id,nombre,lectura_at')->withCount(['acuerdos', 'fotos'])
            ->orderByDesc('fecha')->orderByDesc('id')->get()->map(fn ($a) => $this->formatoListado($a));

        return response()->json([
            'actas' => $actas,
            'visitas_activo' => ModulosOpcionales::activo('visitas'),
            ...$this->opciones($proyecto),
            'permisos' => ['registrar' => $this->puedeRegistrar($proyecto, $usuario)],
        ]);
    }

    public function show(Request $request, Acta $acta): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $acta->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        $acta->load(['participantes.marcadoPor:id,nombres,apellidos', 'acuerdos.actividad:id,nombre,avance,deleted_at', 'proyecto.entidad:id,razon_social', 'fotos']);
        $gestiona = $this->puedeRegistrar($proyecto, $usuario);
        $marca = RolProyecto::contexto($proyecto, $usuario, 'actas')['gestiona'];

        return response()->json([
            ...$this->formatoListado($acta),
            'proyecto' => ['id' => $proyecto->id, 'codigo' => $proyecto->codigo, 'titulo' => $proyecto->titulo, 'entidad' => $proyecto->entidad?->razon_social],
            'hora_inicio' => $acta->hora_inicio ? substr($acta->hora_inicio, 0, 5) : null,
            'hora_fin' => $acta->hora_fin ? substr($acta->hora_fin, 0, 5) : null,
            'lugar' => $acta->lugar,
            'agenda' => $acta->agenda,
            'desarrollo' => $acta->desarrollo,
            'participantes' => $acta->participantes->map(fn ($p) => [
                'id' => $p->id,
                'user_id' => $p->user_id,
                'entidad_contacto_id' => $p->entidad_contacto_id,
                'nombre' => $p->nombre,
                'cargo' => $p->cargo,
                'tipo' => $p->user_id ? 'equipo' : ($p->entidad_contacto_id ? 'entidad' : 'externo'),
                'lectura_at' => $p->lectura_at?->format('Y-m-d H:i:s'),
                'lectura_marcada_por' => $p->marcadoPor?->nombre_completo,
            ])->values(),
            'tipo_visita' => $acta->tipo_visita,
            'fotos' => $acta->fotos->map(fn ($f) => ['id' => $f->id, 'nombre' => $f->nombre_original, 'tamano' => $f->tamano])->values(),
            'acuerdos' => $acta->acuerdos->map(fn ($a) => [
                'id' => $a->id,
                'descripcion' => $a->descripcion,
                'responsable_id' => $a->responsable_id,
                'responsable_nombre' => $a->responsable_nombre,
                'fecha_compromiso' => $a->fecha_compromiso?->format('Y-m-d'),
                'cumplido' => $a->cumplido,
                'actividad' => $a->actividad ? ['id' => $a->actividad->id, 'nombre' => $a->actividad->nombre, 'avance' => $a->actividad->avance, 'eliminada' => $a->actividad->trashed()] : null,
            ])->values(),
            'creado_por' => $acta->created_by ? User::withTrashed()->find($acta->created_by)?->nombre_completo : null,
            ...($gestiona ? $this->opciones($proyecto) : []),
            'permisos' => [
                'editar' => $gestiona,
                'eliminar' => $gestiona,
                'marcar_lectura' => $marca,
            ],
        ]);
    }

    public function store(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        $this->exigirGestion($proyecto, $usuario);
        $datos = $this->validar($request, $proyecto);

        $tipo = $datos['tipo'];
        $acta = DB::transaction(function () use ($proyecto, $datos, $tipo) {
            // Bloquea el proyecto para que dos actas simultaneas no tomen el mismo numero.
            // Reuniones (ACT-001) y visitas (VIS-001) numeran por separado.
            Proyecto::whereKey($proyecto->id)->lockForUpdate()->first();
            $numero = (int) Acta::withTrashed()->where('proyecto_id', $proyecto->id)->where('tipo', $tipo)->max('numero') + 1;

            $acta = Acta::create([
                ...collect($datos)->only(['fecha', 'hora_inicio', 'hora_fin', 'modalidad', 'lugar', 'agenda', 'desarrollo', 'tipo_visita'])->all(),
                'proyecto_id' => $proyecto->id,
                'tipo' => $tipo,
                'numero' => $numero,
                'codigo' => Acta::PREFIJOS[$tipo].'-'.str_pad((string) $numero, 3, '0', STR_PAD_LEFT),
            ]);
            $this->guardarDetalle($acta, $proyecto, $datos);

            return $acta;
        });

        $evento = $tipo === 'visita' ? 'la '.mb_strtolower(etiqueta('modulo.visitas')) : 'la reunión';
        Notificador::enviar($acta->participantes()->whereNotNull('user_id')->pluck('user_id'), 'acta_registrada',
            'Se registró el acta '.$acta->codigo.' de '.$evento.' del '.$acta->fecha->format('d/m/Y'), 'Revísela y confirme su lectura con el '.mb_strtolower(etiqueta('rol.jefe')).'.',
            '/proyectos/'.$proyecto->id.'?pestana=actas', $proyecto);

        return response()->json([
            'message' => "Acta {$acta->codigo} registrada. Marque la lectura de cada participante cuando la confirme.",
            'acta' => ['id' => $acta->id, 'codigo' => $acta->codigo],
        ], 201);
    }

    public function update(Request $request, Acta $acta): JsonResponse
    {
        $proyecto = $acta->proyecto;
        $this->exigirGestion($proyecto, $request->user());
        $datos = $this->validar($request, $proyecto, $acta);

        DB::transaction(function () use ($acta, $proyecto, $datos) {
            // El tipo no cambia despues de registrar el acta (su codigo depende de el).
            $acta->update(collect($datos)->only(['fecha', 'hora_inicio', 'hora_fin', 'modalidad', 'lugar', 'agenda', 'desarrollo', 'tipo_visita'])->all());
            $this->guardarDetalle($acta, $proyecto, $datos);
        });

        return response()->json(['message' => "Acta {$acta->codigo} actualizada."]);
    }

    public function destroy(Request $request, Acta $acta): JsonResponse
    {
        $this->exigirGestion($acta->proyecto, $request->user());
        $acta->delete();

        return response()->json(['message' => "El acta {$acta->codigo} se envió a la Papelera."]);
    }

    /** El jefe marca a mano que un participante confirmo la lectura (o lo desmarca). */
    public function lectura(Request $request, Acta $acta): JsonResponse
    {
        $usuario = $request->user();
        $this->exigirGestion($acta->proyecto, $usuario, false);

        $datos = $request->validate([
            'participantes' => ['required', 'array', 'min:1'],
            'participantes.*' => ['integer', Rule::exists('acta_participantes', 'id')->where('acta_id', $acta->id)->whereNull('deleted_at')],
            'leido' => ['required', 'boolean'],
        ], ['participantes.*.exists' => 'Uno de los participantes no pertenece a esta acta.']);

        $filas = ActaParticipante::whereIn('id', $datos['participantes'])->get();
        foreach ($filas as $p) {
            $p->update($datos['leido'] ? ['lectura_at' => $p->lectura_at ?? now(), 'lectura_marcada_por' => $p->lectura_marcada_por ?? $usuario->id]
                : ['lectura_at' => null, 'lectura_marcada_por' => null]);
        }
        Actividad::registrar('actas', 'lectura', ($datos['leido'] ? 'Marcó la lectura de ' : 'Quitó la lectura de ').$filas->pluck('nombre')->implode(', ').' en '.$acta->descripcionActividad(), $acta);

        return response()->json(['message' => $datos['leido'] ? 'Lectura confirmada.' : 'Se quitó la confirmación de lectura.']);
    }

    /** Marca o desmarca un acuerdo como cumplido. */
    public function cumplimiento(Request $request, ActaAcuerdo $acuerdo): JsonResponse
    {
        $acta = $acuerdo->acta;
        if (! $acta || $acta->trashed()) {
            abort(404, 'El acta de este acuerdo está en la Papelera. Restáurela para marcar sus acuerdos.');
        }
        $this->exigirGestion($acta->proyecto, $request->user(), false);
        $datos = $request->validate(['cumplido' => ['required', 'boolean']]);
        $acuerdo->update($datos);
        Actividad::registrar('actas', 'acuerdo', ($datos['cumplido'] ? 'Marcó como cumplido' : 'Marcó como pendiente').' el acuerdo "'.$acuerdo->descripcion.'" de '.$acta->descripcionActividad(), $acta);

        return response()->json(['message' => $datos['cumplido'] ? 'Acuerdo cumplido.' : 'Acuerdo pendiente.']);
    }

    /** Sube fotos a una visita de campo (hasta MAX_FOTOS por visita). */
    public function subirFotos(Request $request, Acta $acta): JsonResponse
    {
        $this->exigirGestion($acta->proyecto, $request->user(), false);
        if ($acta->tipo !== 'visita') {
            abort(422, 'Las fotos solo se agregan a las visitas de campo.');
        }
        $disponibles = self::MAX_FOTOS - $acta->fotos()->count();
        $request->validate([
            'fotos' => ['required', 'array', 'min:1', 'max:'.max($disponibles, 1)],
            'fotos.*' => ['file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ], [
            'fotos.required' => 'Elija al menos una foto.',
            'fotos.max' => $disponibles > 0 ? "Puede agregar hasta {$disponibles} foto(s) más (máximo ".self::MAX_FOTOS.' por visita).' : 'La visita ya tiene el máximo de '.self::MAX_FOTOS.' fotos.',
            'fotos.*.mimes' => 'Cada foto debe ser JPG, PNG o WEBP.',
            'fotos.*.max' => 'Cada foto puede pesar hasta 5 MB.',
            'fotos.*.uploaded' => 'No se pudo subir una foto: el servidor acepta archivos de hasta '.Archivos::limiteServidor().'.',
        ]);
        if ($disponibles <= 0) {
            abort(422, 'La visita ya tiene el máximo de '.self::MAX_FOTOS.' fotos.');
        }

        foreach ($request->file('fotos') as $foto) {
            Archivos::guardar($foto, $acta, 'foto_visita', "proyectos/{$acta->proyecto_id}/actas/{$acta->id}", 1);
        }
        $total = count($request->file('fotos'));
        Actividad::registrar('actas', 'editar', 'Agregó '.$total.' foto(s) a '.$acta->descripcionActividad(), $acta);

        return response()->json(['message' => $total === 1 ? 'Foto agregada.' : "Se agregaron {$total} fotos."]);
    }

    /** Muestra una foto de la visita (en linea, para la galeria). */
    public function verFoto(Request $request, Acta $acta, Archivo $archivo): BinaryFileResponse
    {
        AccesoProyectos::verificar($acta->proyecto, $request->user());
        $this->exigirFotoDeActa($acta, $archivo);
        if (! Storage::disk('local')->exists($archivo->ruta)) {
            abort(404, 'La foto ya no se encuentra en el servidor.');
        }

        return response()->file(Storage::disk('local')->path($archivo->ruta), [
            'Content-Type' => $archivo->mime ?: 'image/jpeg',
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }

    public function quitarFoto(Request $request, Acta $acta, Archivo $archivo): JsonResponse
    {
        $this->exigirGestion($acta->proyecto, $request->user(), false);
        $this->exigirFotoDeActa($acta, $archivo);
        $archivo->delete();
        Actividad::registrar('actas', 'editar', 'Quitó la foto "'.$archivo->nombre_original.'" de '.$acta->descripcionActividad(), $acta);

        return response()->json(['message' => 'La foto se envió a la Papelera.']);
    }

    private function exigirFotoDeActa(Acta $acta, Archivo $archivo): void
    {
        if ($archivo->archivable_type !== Acta::class || (int) $archivo->archivable_id !== $acta->id || $archivo->categoria !== 'foto_visita') {
            abort(404, 'La foto no pertenece a esta visita.');
        }
    }

    /** PDF del acta: "Acta ACT-004 - PIA-2026-0001 - 14-10-2026.pdf". */
    public function pdf(Request $request, Acta $acta): Response
    {
        $proyecto = $acta->proyecto;
        AccesoProyectos::verificar($proyecto, $request->user());
        $acta->load(['participantes', 'acuerdos', 'proyecto.entidad', 'proyecto.integrantes.usuario', 'fotos']);
        // Fotos de la visita como imagenes incrustadas (dompdf no lee el disco privado por URL).
        $fotos = $acta->fotos->filter(fn ($f) => Storage::disk('local')->exists($f->ruta))
            ->map(fn ($f) => 'data:'.($f->mime ?: 'image/jpeg').';base64,'.base64_encode(Storage::disk('local')->get($f->ruta)))
            ->values()->all();

        $logo = null;
        $ruta = Configuracion::valor('institucion.logo');
        if ($ruta && Storage::disk('local')->exists($ruta)) {
            $logo = 'data:'.(Storage::disk('local')->mimeType($ruta) ?: 'image/png').';base64,'.base64_encode(Storage::disk('local')->get($ruta));
        }

        $pdf = Pdf::loadView('pdf.acta', [
            'acta' => $acta,
            'proyecto' => $proyecto,
            'jefe' => $proyecto->integrantes->firstWhere('cargo', 'jefe_principal')?->usuario?->nombre_completo,
            'modalidad' => Acta::MODALIDADES[$acta->modalidad] ?? $acta->modalidad,
            'fotos' => $fotos,
            'institucion' => [
                'nombre' => Configuracion::valor('institucion.nombre'),
                'sistema' => Configuracion::valor('institucion.nombre_sistema'),
                'sigla' => Configuracion::valor('institucion.sigla'),
                'pie' => Configuracion::valor('institucion.pie_pdf'),
                'logo' => $logo,
            ],
            'generado' => now()->format('d/m/Y H:i'),
            'marca' => Personalizacion::marcaPdf(),
            'color' => preg_match('/^#[0-9a-f]{6}$/i', (string) Configuracion::valor('apariencia.color_primario')) ? Configuracion::valor('apariencia.color_primario') : '#1d4f91',
        ])->setPaper('a4')->setOption('isFontSubsettingEnabled', true);

        Actividad::registrar('actas', 'pdf', 'Descargó el PDF de '.$acta->descripcionActividad(), $acta);

        return $pdf->download('Acta '.$acta->codigo.' - '.$proyecto->codigo.' - '.$acta->fecha->format('d-m-Y').'.pdf');
    }

    // ------------------------------------------------------------------

    private function puedeRegistrar(Proyecto $proyecto, User $usuario): bool
    {
        return RolProyecto::contexto($proyecto, $usuario, 'actas')['gestiona']
            && in_array($proyecto->estado, ['en_ejecucion', 'suspendido'], true);
    }

    private function exigirGestion(Proyecto $proyecto, User $usuario, bool $exigirEstado = true): void
    {
        AccesoProyectos::verificar($proyecto, $usuario);
        if (! RolProyecto::contexto($proyecto, $usuario, 'actas')['gestiona']) {
            abort(403, 'Solo el administrador o un '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto puede gestionar sus actas.');
        }
        if ($exigirEstado) {
            RolProyecto::exigirEstado($proyecto, ['en_ejecucion', 'suspendido'], 'sus actas solo se pueden consultar.');
        }
    }

    /** Equipo y contactos de la entidad para elegir participantes y responsables. */
    private function opciones(Proyecto $proyecto): array
    {
        return [
            'equipo' => $proyecto->integrantes()->with('usuario:id,nombres,apellidos')->get()
                ->map(fn ($i) => ['id' => $i->user_id, 'nombre' => $i->usuario?->nombre_completo, 'cargo' => EquipoProyecto::cargo($i)])->values(),
            'contactos' => EntidadContacto::where('entidad_id', $proyecto->entidad_id)->orderBy('nombres')->get(['id', 'nombres', 'cargo'])
                ->map(fn ($c) => ['id' => $c->id, 'nombre' => $c->nombres, 'cargo' => $c->cargo])->values(),
            'modalidades' => collect(Acta::MODALIDADES)->map(fn ($n, $v) => ['valor' => $v, 'nombre' => $n])->values(),
            'fases' => $proyecto->fases()->get(['id', 'orden', 'nombre', 'estado'])->map(fn ($f) => $f->only(['id', 'orden', 'nombre', 'estado']))->values(),
        ];
    }

    private function validar(Request $request, Proyecto $proyecto, ?Acta $acta = null): array
    {
        $equipo = $proyecto->integrantes()->pluck('user_id')->all();
        $contactos = EntidadContacto::withTrashed()->where('entidad_id', $proyecto->entidad_id)->pluck('id')->all();

        // Al editar, el tipo es el del acta; al registrar llega en la peticion (por defecto, reunion).
        $tipo = $acta?->tipo ?? ($request->input('tipo') ?: 'reunion');
        if (! array_key_exists($tipo, Acta::TIPOS)) {
            throw ValidationException::withMessages(['tipo' => 'El tipo de acta no es válido.']);
        }
        if ($tipo === 'visita' && ! $acta) {
            ModulosOpcionales::exigir('visitas');
        }
        $esVisita = $tipo === 'visita';

        $datos = $request->validate([
            'tipo_visita' => $esVisita ? ['required', Rule::in(array_keys(Acta::TIPOS_VISITA))] : ['prohibited'],
            'fecha' => ['required', 'date', 'before_or_equal:today'],
            'hora_inicio' => ['nullable', 'date_format:H:i'],
            'hora_fin' => ['nullable', 'date_format:H:i', ...($request->filled('hora_inicio') ? ['after:hora_inicio'] : [])],
            // La visita de campo es presencial.
            'modalidad' => [$esVisita ? 'nullable' : 'required', Rule::in(array_keys(Acta::MODALIDADES))],
            'lugar' => ['nullable', 'string', 'max:200'],
            'agenda' => ['nullable', 'string', 'max:500000'],
            'desarrollo' => ['nullable', 'string', 'max:2000000'],
            'participantes' => ['required', 'array', 'min:1', 'max:50'],
            'participantes.*.id' => ['nullable', 'integer'],
            'participantes.*.user_id' => ['nullable', 'integer', Rule::in($equipo)],
            'participantes.*.entidad_contacto_id' => ['nullable', 'integer', Rule::in($contactos)],
            'participantes.*.nombre' => ['nullable', 'string', 'max:200'],
            'participantes.*.cargo' => ['nullable', 'string', 'max:150'],
            'acuerdos' => ['nullable', 'array', 'max:50'],
            'acuerdos.*.id' => ['nullable', 'integer'],
            'acuerdos.*.descripcion' => ['required', 'string', 'min:3', 'max:500'],
            'acuerdos.*.responsable_id' => ['nullable', 'integer', Rule::in($equipo)],
            'acuerdos.*.responsable_nombre' => ['nullable', 'string', 'max:200'],
            'acuerdos.*.fecha_compromiso' => ['nullable', 'date'],
            'acuerdos.*.cumplido' => ['nullable', 'boolean'],
            'acuerdos.*.crear_actividad' => ['nullable', 'boolean'],
            'acuerdos.*.proyecto_fase_id' => ['nullable', 'integer'],
        ], [
            'fecha.before_or_equal' => 'El acta se registra después de la reunión o visita: la fecha no puede ser futura.',
            'tipo_visita.required' => 'Indique si la visita fue programada o sin aviso.',
            'tipo_visita.prohibited' => 'El tipo de visita solo aplica a las visitas de campo.',
            'hora_fin.after' => 'La hora de fin debe ser posterior a la de inicio.',
            'participantes.required' => 'Agregue al menos un participante.',
            'participantes.min' => 'Agregue al menos un participante.',
            'participantes.*.user_id.in' => 'Un participante elegido ya no es parte del equipo del proyecto.',
            'participantes.*.entidad_contacto_id.in' => 'Un contacto elegido no pertenece a la entidad del proyecto.',
            'acuerdos.*.descripcion.required' => 'Escriba la descripción de cada acuerdo.',
            'acuerdos.*.responsable_id.in' => 'El responsable de un acuerdo debe ser parte del equipo.',
        ], [
            'fecha' => 'fecha', 'modalidad' => 'modalidad', 'lugar' => 'lugar', 'hora_inicio' => 'hora de inicio', 'hora_fin' => 'hora de fin',
            'participantes.*.nombre' => 'nombre del participante', 'participantes.*.cargo' => 'cargo del participante',
            'acuerdos.*.descripcion' => 'descripción del acuerdo', 'acuerdos.*.responsable_nombre' => 'responsable del acuerdo',
            'acuerdos.*.fecha_compromiso' => 'fecha de compromiso',
        ]);

        $errores = [];
        $vistos = [];
        foreach ($datos['participantes'] as $i => $p) {
            $clave = ! empty($p['user_id']) ? 'u'.$p['user_id'] : (! empty($p['entidad_contacto_id']) ? 'c'.$p['entidad_contacto_id'] : 'n'.mb_strtolower(trim($p['nombre'] ?? '')));
            if (empty($p['user_id']) && empty($p['entidad_contacto_id']) && trim($p['nombre'] ?? '') === '') {
                $errores["participantes.{$i}.nombre"] = 'Escriba el nombre del participante externo.';
            } elseif (isset($vistos[$clave])) {
                $errores["participantes.{$i}.nombre"] = 'Este participante está repetido.';
            }
            $vistos[$clave] = true;
        }
        foreach ($datos['acuerdos'] ?? [] as $i => $a) {
            if (! empty($a['crear_actividad']) && empty($a['fecha_compromiso'])) {
                $errores["acuerdos.{$i}.fecha_compromiso"] = 'Para crear la actividad en el cronograma indique la fecha de compromiso.';
            }
        }
        if ($errores) {
            throw ValidationException::withMessages($errores);
        }

        $datos['agenda'] = $this->html($datos['agenda'] ?? null);
        $datos['desarrollo'] = $this->html($datos['desarrollo'] ?? null);
        $datos['tipo'] = $tipo;
        $datos['tipo_visita'] = $esVisita ? $datos['tipo_visita'] : null;
        if ($esVisita) {
            $datos['modalidad'] = 'presencial';
        }

        return $datos;
    }

    private function html(?string $html): ?string
    {
        $limpio = HtmlSeguro::limpiar($html);

        return HtmlSeguro::estaVacio($limpio) ? null : $limpio;
    }

    /**
     * Sincroniza participantes y acuerdos: actualiza los que vienen con id,
     * crea los nuevos y envia a la Papelera los que se quitaron.
     */
    private function guardarDetalle(Acta $acta, Proyecto $proyecto, array $datos): void
    {
        $usuarios = User::withTrashed()->whereIn('id', collect($datos['participantes'])->pluck('user_id')->merge(collect($datos['acuerdos'] ?? [])->pluck('responsable_id'))->filter())->get()->keyBy('id');
        $contactos = EntidadContacto::withTrashed()->whereIn('id', collect($datos['participantes'])->pluck('entidad_contacto_id')->filter())->get()->keyBy('id');

        $cargos = $proyecto->integrantes()->get()->mapWithKeys(fn ($i) => [$i->user_id => EquipoProyecto::cargo($i)]);

        $conservar = [];
        foreach ($datos['participantes'] as $p) {
            $fila = ! empty($p['id']) ? $acta->participantes()->whereKey($p['id'])->first() : null;
            $valores = [
                'user_id' => $p['user_id'] ?? null,
                'entidad_contacto_id' => empty($p['user_id']) ? ($p['entidad_contacto_id'] ?? null) : null,
                'nombre' => ! empty($p['user_id']) ? $usuarios[$p['user_id']]->nombre_completo
                    : (! empty($p['entidad_contacto_id']) ? $contactos[$p['entidad_contacto_id']]->nombres : trim($p['nombre'])),
                'cargo' => ($p['cargo'] ?? null) ?: match (true) {
                    ! empty($p['user_id']) => $cargos[$p['user_id']] ?? null,
                    ! empty($p['entidad_contacto_id']) => $contactos[$p['entidad_contacto_id']]->cargo,
                    default => null,
                },
            ];
            $fila ? $fila->update($valores) : $fila = $acta->participantes()->create($valores);
            $conservar[] = $fila->id;
        }
        $acta->participantes()->whereNotIn('id', $conservar)->get()->each->delete();

        $conservar = [];
        $creadas = [];
        foreach (array_values($datos['acuerdos'] ?? []) as $orden => $a) {
            $fila = ! empty($a['id']) ? $acta->acuerdos()->whereKey($a['id'])->first() : null;
            $valores = [
                'descripcion' => $a['descripcion'],
                'responsable_id' => $a['responsable_id'] ?? null,
                'responsable_nombre' => ! empty($a['responsable_id']) ? $usuarios[$a['responsable_id']]->nombre_completo : (trim($a['responsable_nombre'] ?? '') ?: null),
                'fecha_compromiso' => $a['fecha_compromiso'] ?? null,
                'cumplido' => (bool) ($a['cumplido'] ?? false),
                'orden' => $orden,
            ];
            $fila ? $fila->update($valores) : $fila = $acta->acuerdos()->create($valores);

            // Convertir el acuerdo en actividad del cronograma (una sola vez).
            if (! empty($a['crear_actividad']) && ! $fila->actividad_id && $fila->fecha_compromiso) {
                $fase = $proyecto->fases()->whereKey($a['proyecto_fase_id'] ?? 0)->first()
                    ?? $proyecto->fases()->activa()->first()
                    ?? $proyecto->fases()->orderByDesc('orden')->first();
                $inicio = $acta->fecha->max($proyecto->fecha_inicio ?? $acta->fecha);
                $actividad = CronogramaActividad::create([
                    'proyecto_id' => $proyecto->id,
                    'proyecto_fase_id' => $fase->id,
                    'nombre' => mb_substr($fila->descripcion, 0, 200),
                    'descripcion' => 'Acuerdo del '.$acta->codigo.' del '.$acta->fecha->format('d/m/Y'),
                    'es_hito' => false,
                    'fecha_inicio' => $inicio->gt($fila->fecha_compromiso) ? $fila->fecha_compromiso : $inicio,
                    'fecha_fin' => $fila->fecha_compromiso,
                    'responsable_id' => $fila->responsable_id,
                    'avance' => $fila->cumplido ? 100 : 0,
                ]);
                $fila->forceFill(['actividad_id' => $actividad->id])->save();
                $creadas[] = $actividad->nombre;
            }
            $conservar[] = $fila->id;
        }
        $acta->acuerdos()->whereNotIn('id', $conservar)->get()->each->delete();

        if ($creadas) {
            Actividad::registrar('actas', 'acuerdo', 'Convirtió en actividad del cronograma: '.implode('; ', $creadas).' ('.$acta->codigo.')', $acta);
        }
    }

    private function formatoListado(Acta $a, bool $conProyecto = false): array
    {
        $total = $a->participantes->count();

        return [
            'id' => $a->id,
            'codigo' => $a->codigo,
            'tipo' => $a->tipo,
            'tipo_nombre' => $a->tipo === 'visita' ? etiqueta('modulo.visitas') : Acta::TIPOS['reunion'],
            'tipo_visita_nombre' => $a->tipo_visita ? (Acta::TIPOS_VISITA[$a->tipo_visita] ?? $a->tipo_visita) : null,
            'fotos_total' => $a->fotos_count ?? $a->fotos->count(),
            ...($conProyecto ? ['proyecto' => $a->proyecto ? ['id' => $a->proyecto->id, 'codigo' => $a->proyecto->codigo, 'titulo' => $a->proyecto->titulo] : null] : []),
            'fecha' => $a->fecha?->format('Y-m-d'),
            'modalidad' => $a->modalidad,
            'modalidad_nombre' => Acta::MODALIDADES[$a->modalidad] ?? $a->modalidad,
            'lugar' => $a->lugar,
            'participantes_nombres' => $a->participantes->pluck('nombre')->values(),
            'acuerdos_total' => $a->acuerdos_count ?? $a->acuerdos->count(),
            'lecturas' => ['confirmadas' => $a->participantes->whereNotNull('lectura_at')->count(), 'total' => $total],
        ];
    }
}
