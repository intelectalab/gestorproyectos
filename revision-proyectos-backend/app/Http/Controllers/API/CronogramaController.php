<?php

namespace App\Http\Controllers\API;

use App\Exports\PlantillaCronogramaExport;
use App\Http\Controllers\Controller;
use App\Imports\LecturaExcel;
use App\Models\Archivo;
use App\Models\CronogramaActividad;
use App\Models\CronogramaReprogramacion;
use App\Models\Entregable;
use App\Models\Proyecto;
use App\Models\ProyectoIntegrante;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Actividad;
use App\Services\Archivos;
use App\Services\Configuracion;
use App\Services\Notificador;
use App\Services\RolProyecto;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Maatwebsite\Excel\Facades\Excel;
use PhpOffice\PhpSpreadsheet\Shared\Date as ExcelDate;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Cronograma: actividades e hitos por fase, linea base y reprogramaciones.
 *
 *  - Administrador y jefe: crean, editan y eliminan actividades, fijan la
 *    linea base y resuelven reprogramaciones.
 *  - Consultor: actualiza el avance de las actividades a su cargo y pide
 *    reprogramarlas (la linea base no cambia).
 */
class CronogramaController extends Controller
{
    public function show(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = RolProyecto::contexto($proyecto, $usuario, 'proyectos');
        $diasAviso = (int) Configuracion::valor('semaforo.ambar_dias', 5);

        $proyecto->load(['fases', 'actividades.responsable:id,nombres,apellidos', 'actividades.fase:id,orden,nombre']);
        $actividades = $proyecto->actividades->sortBy(fn ($a) => sprintf('%02d-%s-%05d', $a->fase?->orden, $a->fecha_inicio->format('Ymd'), $a->orden * 1000 + $a->id))->values();

        $reprogramaciones = CronogramaReprogramacion::with(['actividad:id,nombre,responsable_id', 'solicitante:id,nombres,apellidos', 'resolutor:id,nombres,apellidos'])
            ->whereIn('actividad_id', CronogramaActividad::withTrashed()->where('proyecto_id', $proyecto->id)->select('id'))
            ->orderByRaw("CASE WHEN estado = 'pendiente' THEN 0 ELSE 1 END")->orderByDesc('id')->limit(100)->get();
        $pendientes = $reprogramaciones->where('estado', 'pendiente')->pluck('actividad_id')->all();

        $activo = $proyecto->estado === 'en_ejecucion';
        $planifica = in_array($proyecto->estado, ['borrador', 'en_ejecucion'], true);

        // Fechas limite de los entregables del ciclo vigente (vista Calendario). El consultor ve solo los suyos.
        $entregables = Entregable::with('fase:id,orden')
            ->where('proyecto_id', $proyecto->id)->where('tipo', 'entregable')->whereNotNull('fecha_limite')
            ->whereHas('fase', fn ($f) => $f->whereColumn('proyecto_fases.ciclo_actual', 'entregables.ciclo'))
            ->when($ctx['es_consultor'] && ! $ctx['gestiona'], fn ($q) => $q->whereHas('asignados', fn ($a) => $a->where('users.id', $usuario->id)))
            ->orderBy('fecha_limite')->get();
        $adjuntos = $this->adjuntos($proyecto);

        return response()->json([
            'proyecto' => [
                'id' => $proyecto->id, 'codigo' => $proyecto->codigo, 'estado' => $proyecto->estado,
                'fecha_inicio' => $proyecto->fecha_inicio?->format('Y-m-d'), 'fecha_fin' => $proyecto->fecha_fin?->format('Y-m-d'),
            ],
            'linea_base' => $proyecto->linea_base_at ? [
                'fecha' => $proyecto->linea_base_at->format('Y-m-d H:i:s'),
                'por' => User::withTrashed()->find($proyecto->linea_base_por)?->nombre_completo,
            ] : null,
            'fases' => $proyecto->fases->map(fn ($f) => [
                'id' => $f->id, 'orden' => $f->orden, 'nombre' => $f->nombre, 'estado' => $f->estado,
                'fecha_inicio' => $f->fecha_inicio?->format('Y-m-d'), 'fecha_fin' => $f->fecha_fin?->format('Y-m-d'),
            ])->values(),
            'actividades' => $actividades->map(fn ($a) => [
                'id' => $a->id,
                'proyecto_fase_id' => $a->proyecto_fase_id,
                'fase_orden' => $a->fase?->orden,
                'nombre' => $a->nombre,
                'descripcion' => $a->descripcion,
                'es_hito' => $a->es_hito,
                'fecha_inicio' => $a->fecha_inicio->format('Y-m-d'),
                'fecha_fin' => $a->fecha_fin->format('Y-m-d'),
                'base_inicio' => $a->base_inicio?->format('Y-m-d'),
                'base_fin' => $a->base_fin?->format('Y-m-d'),
                'responsable_id' => $a->responsable_id,
                'responsable' => $a->responsable?->nombre_completo,
                'avance' => $a->avance,
                'estado' => $a->estado($diasAviso),
                'estado_nombre' => CronogramaActividad::ESTADOS[$a->estado($diasAviso)],
                'reprogramacion_pendiente' => in_array($a->id, $pendientes, true),
                'puede_avance' => $activo && ($ctx['gestiona'] || ($ctx['es_consultor'] && $a->responsable_id === $usuario->id)),
                'puede_reprogramar' => $activo && $ctx['es_consultor'] && $a->responsable_id === $usuario->id && ! in_array($a->id, $pendientes, true),
            ])->values(),
            'reprogramaciones' => $reprogramaciones->map(fn ($r) => [
                'id' => $r->id,
                'actividad' => $r->actividad?->nombre,
                'actividad_id' => $r->actividad_id,
                'inicio_anterior' => $r->inicio_anterior->format('Y-m-d'),
                'fin_anterior' => $r->fin_anterior->format('Y-m-d'),
                'inicio_nuevo' => $r->inicio_nuevo->format('Y-m-d'),
                'fin_nuevo' => $r->fin_nuevo->format('Y-m-d'),
                'motivo' => $r->motivo,
                'estado' => $r->estado,
                'estado_nombre' => CronogramaReprogramacion::ESTADOS[$r->estado] ?? $r->estado,
                'solicitante' => $r->solicitante?->nombre_completo,
                'solicitado_at' => $r->created_at?->format('Y-m-d H:i:s'),
                'resolutor' => $r->resolutor?->nombre_completo,
                'resuelto_at' => $r->resuelto_at?->format('Y-m-d H:i:s'),
                'respuesta' => $r->respuesta,
            ])->values(),
            'entregables' => $entregables->map(fn (Entregable $e) => [
                'id' => $e->id, 'titulo' => $e->titulo, 'fase_orden' => $e->fase?->orden,
                'fecha_limite' => $e->fecha_limite->format('Y-m-d'), 'estado' => $e->estado,
                'estado_nombre' => Entregable::ESTADOS[$e->estado] ?? $e->estado,
            ])->values(),
            'adjunto' => [
                'vigente' => $adjuntos->first()?->resumen(),
                'versiones' => $adjuntos->map(fn (Archivo $a) => $a->resumen())->values(),
            ],
            'responsables' => $proyecto->integrantes()->with('usuario:id,nombres,apellidos')->get()
                ->map(fn ($i) => ['id' => $i->user_id, 'nombre' => $i->usuario?->nombre_completo, 'tipo' => $i->tipo])->values(),
            'dias_aviso' => $diasAviso,
            'permisos' => [
                'gestionar' => $planifica && $ctx['gestiona'],
                'fijar_base' => $planifica && $ctx['gestiona'],
                'adjunto' => $this->puedeAdjuntar($proyecto, $ctx),
                'resolver' => $activo && ($ctx['es_jefe'] || ($ctx['gestiona'] && $ctx['rol'] === 'administrador')),
                'rol' => $ctx['rol'],
            ],
        ]);
    }

    public function store(Request $request, Proyecto $proyecto): JsonResponse
    {
        $this->exigirGestion($proyecto, $request->user());
        $datos = $this->validar($request, $proyecto);
        $actividad = $proyecto->actividades()->create($datos);
        $this->avisarResponsable($actividad, null);

        return response()->json(['message' => ($actividad->es_hito ? 'Hito' : 'Actividad').' "'.$actividad->nombre.'" agregado al cronograma.', 'actividad' => ['id' => $actividad->id]], 201);
    }

    public function update(Request $request, CronogramaActividad $actividad): JsonResponse
    {
        $proyecto = $actividad->proyecto;
        $this->exigirGestion($proyecto, $request->user());
        $previo = $actividad->responsable_id;
        $actividad->update($this->validar($request, $proyecto));
        $this->avisarResponsable($actividad, $previo);

        return response()->json(['message' => 'Actividad actualizada.']);
    }

    public function destroy(Request $request, CronogramaActividad $actividad): JsonResponse
    {
        $proyecto = $actividad->proyecto;
        $this->exigirGestion($proyecto, $request->user());
        if ($actividad->reprogramaciones()->where('estado', 'pendiente')->exists()) {
            abort(422, 'La actividad tiene una reprogramación pendiente. Resuélvala antes de eliminarla.');
        }
        $actividad->delete();

        return response()->json(['message' => 'La actividad se envió a la Papelera.']);
    }

    /** El responsable (o quien gestiona) actualiza el avance. */
    public function avance(Request $request, CronogramaActividad $actividad): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $actividad->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = RolProyecto::contexto($proyecto, $usuario, 'proyectos');
        RolProyecto::exigirEstado($proyecto, ['en_ejecucion'], 'el avance de sus actividades no se puede cambiar.');
        if (! $ctx['gestiona'] && ! ($ctx['es_consultor'] && $actividad->responsable_id === $usuario->id)) {
            abort(403, 'Solo el responsable de la actividad o el '.mb_strtolower(etiqueta('rol.jefe')).' puede actualizar su avance.');
        }

        $datos = $request->validate(['avance' => ['required', 'integer', 'between:0,100']], [
            'avance.between' => 'El avance debe estar entre 0 y 100 %.',
        ], ['avance' => 'avance']);
        $actividad->update($datos);

        return response()->json(['message' => $datos['avance'] === 100 ? 'Actividad marcada como completada.' : "Avance actualizado a {$datos['avance']} %."]);
    }

    /** Copia las fechas actuales de todas las actividades como linea base. */
    public function fijarLineaBase(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        $this->exigirGestion($proyecto, $usuario);
        $total = $proyecto->actividades()->count();
        if ($total === 0) {
            abort(422, 'Agregue actividades al cronograma antes de fijar la línea base.');
        }

        $habia = $proyecto->linea_base_at !== null;
        DB::transaction(function () use ($proyecto, $usuario) {
            $proyecto->actividades()->update(['base_inicio' => DB::raw('fecha_inicio'), 'base_fin' => DB::raw('fecha_fin'), 'updated_by' => $usuario->id]);
            $proyecto->forceFill(['linea_base_at' => now(), 'linea_base_por' => $usuario->id])->saveQuietly();
        });
        Actividad::registrar('cronograma', 'linea_base', ($habia ? 'Volvió a fijar' : 'Fijó').' la línea base del cronograma de '.$proyecto->codigo." ({$total} actividades)", $proyecto);

        return response()->json(['message' => "Línea base fijada con {$total} actividad(es). Los cambios de fechas posteriores se compararán con ella."]);
    }

    /** El consultor responsable pide cambiar las fechas. */
    public function solicitarReprogramacion(Request $request, CronogramaActividad $actividad): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $actividad->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = RolProyecto::contexto($proyecto, $usuario, 'proyectos');
        RolProyecto::exigirEstado($proyecto, ['en_ejecucion'], 'no se pueden pedir reprogramaciones.');
        if (! $ctx['es_consultor'] || $actividad->responsable_id !== $usuario->id) {
            abort(403, 'Solo el '.mb_strtolower(etiqueta('rol.consultor')).' responsable de la actividad puede pedir su reprogramación.');
        }
        if ($actividad->reprogramaciones()->where('estado', 'pendiente')->exists()) {
            abort(422, 'Ya hay una solicitud pendiente para esta actividad. Espere a que la resuelvan.');
        }

        $datos = $request->validate([
            'fecha_inicio' => ['required', 'date'],
            'fecha_fin' => ['required', 'date', 'after_or_equal:fecha_inicio'],
            'motivo' => ['required', 'string', 'min:10', 'max:1000'],
        ], [
            'fecha_fin.after_or_equal' => 'La nueva fecha de fin no puede ser anterior a la de inicio.',
            'motivo.min' => 'Explique el motivo con al menos 10 caracteres.',
        ], ['fecha_inicio' => 'nueva fecha de inicio', 'fecha_fin' => 'nueva fecha de fin', 'motivo' => 'motivo']);
        $this->validarPeriodo($proyecto, $datos['fecha_inicio'], $datos['fecha_fin'], 'fecha_fin');

        if ($datos['fecha_inicio'] === $actividad->fecha_inicio->format('Y-m-d') && $datos['fecha_fin'] === $actividad->fecha_fin->format('Y-m-d')) {
            throw ValidationException::withMessages(['fecha_fin' => 'Las fechas pedidas son iguales a las actuales.']);
        }

        $actividad->reprogramaciones()->create([
            'solicitado_por' => $usuario->id,
            'inicio_anterior' => $actividad->fecha_inicio,
            'fin_anterior' => $actividad->fecha_fin,
            'inicio_nuevo' => $datos['fecha_inicio'],
            'fin_nuevo' => $datos['fecha_fin'],
            'motivo' => $datos['motivo'],
            'estado' => 'pendiente',
        ]);
        Notificador::enviar(Notificador::equipo($proyecto, 'jefe'), 'reprogramacion_solicitada',
            $usuario->nombre_completo.' pide reprogramar "'.$actividad->nombre.'"', 'Nuevo fin: '.Carbon::parse($datos['fecha_fin'])->format('d/m/Y').'. Motivo: '.$datos['motivo'],
            '/proyectos/'.$proyecto->id.'?pestana=cronograma', $proyecto);
        Actividad::registrar('cronograma', 'reprogramacion', 'Pidió reprogramar "'.$actividad->nombre.'" al '.Carbon::parse($datos['fecha_fin'])->format('d/m/Y').'. Motivo: '.$datos['motivo'], $actividad);

        return response()->json(['message' => 'Solicitud enviada. El '.mb_strtolower(etiqueta('rol.jefe')).' la aprobará o rechazará.'], 201);
    }

    public function resolverReprogramacion(Request $request, CronogramaReprogramacion $reprogramacion): JsonResponse
    {
        $usuario = $request->user();
        $actividad = $reprogramacion->actividad;
        $proyecto = $actividad->proyecto;
        AccesoProyectos::verificar($proyecto, $usuario);
        $ctx = RolProyecto::contexto($proyecto, $usuario, 'proyectos');
        RolProyecto::exigirEstado($proyecto, ['en_ejecucion'], 'no se pueden resolver reprogramaciones.');
        if (! $ctx['es_jefe'] && ! ($ctx['gestiona'] && $ctx['rol'] === 'administrador')) {
            abort(403, 'Solo el '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto o el administrador puede resolver la solicitud.');
        }
        if ($reprogramacion->estado !== 'pendiente') {
            abort(422, 'La solicitud ya fue '.mb_strtolower(CronogramaReprogramacion::ESTADOS[$reprogramacion->estado]).'.');
        }
        if ($actividad->trashed()) {
            abort(422, 'La actividad está en la Papelera; restáurela antes de resolver la solicitud.');
        }

        $datos = $request->validate([
            'estado' => ['required', Rule::in(['aprobada', 'rechazada'])],
            'respuesta' => [Rule::requiredIf($request->input('estado') === 'rechazada'), 'nullable', 'string', 'max:500'],
        ], ['respuesta.required' => 'Explique por qué rechaza la solicitud.'], ['respuesta' => 'respuesta']);

        DB::transaction(function () use ($reprogramacion, $actividad, $datos, $usuario) {
            $reprogramacion->update([
                'estado' => $datos['estado'],
                'respuesta' => $datos['respuesta'] ?? null,
                'resuelto_por' => $usuario->id,
                'resuelto_at' => now(),
            ]);
            if ($datos['estado'] === 'aprobada') {
                // La linea base (base_inicio/base_fin) no se toca.
                $actividad->update(['fecha_inicio' => $reprogramacion->inicio_nuevo, 'fecha_fin' => $reprogramacion->fin_nuevo]);
            }
            Actividad::registrar('cronograma', 'reprogramacion', ($datos['estado'] === 'aprobada' ? 'Aprobó' : 'Rechazó').' la reprogramación de "'.$actividad->nombre.'"'
                .($datos['respuesta'] ?? null ? '. Respuesta: '.$datos['respuesta'] : ''), $actividad);
        });

        Notificador::enviar($reprogramacion->solicitado_por, 'reprogramacion_resuelta',
            'Su pedido de reprogramar "'.$actividad->nombre.'" fue '.($datos['estado'] === 'aprobada' ? 'aprobado' : 'rechazado'),
            $datos['respuesta'] ?? null, '/proyectos/'.$proyecto->id.'?pestana=cronograma', $proyecto);

        return response()->json(['message' => $datos['estado'] === 'aprobada' ? 'Reprogramación aprobada: se cambiaron las fechas y se conserva la línea base.' : 'Reprogramación rechazada.']);
    }

    /** Plantilla de Excel para importar actividades: "Plantilla cronograma - PIA-2026-0001.xlsx". */
    public function plantilla(Request $request, Proyecto $proyecto): BinaryFileResponse
    {
        AccesoProyectos::verificar($proyecto, $request->user());
        $fases = $proyecto->fases()->get(['orden', 'nombre'])->map(fn ($f) => ['orden' => $f->orden, 'nombre' => $f->nombre])->all();
        $equipo = $proyecto->integrantes()->with('usuario:id,nombres,apellidos,username,email')->get()
            ->map(fn ($i) => ['usuario' => $i->usuario?->username, 'correo' => $i->usuario?->email, 'nombre' => $i->usuario?->nombre_completo, 'cargo' => ProyectoIntegrante::nombreCargo($i->cargo)])->all();
        $inicio = $proyecto->fecha_inicio ?? now();
        $ejemplo = ['1', 'Ejemplo: reunión de arranque (borre esta fila)', 'No', $inicio->format('d/m/Y'), $inicio->copy()->addDays(4)->format('d/m/Y'), $equipo[0]['usuario'] ?? '', '0', ''];

        return Excel::download(new PlantillaCronogramaExport($fases, $equipo, $ejemplo), 'Plantilla cronograma - '.$proyecto->codigo.'.xlsx');
    }

    /**
     * Importa actividades desde la plantilla. Se valida todo el archivo y, si
     * una fila tiene errores, no se guarda ninguna (todo o nada).
     */
    public function importar(Request $request, Proyecto $proyecto): JsonResponse
    {
        $this->exigirGestion($proyecto, $request->user());
        $request->validate([
            'archivo' => ['bail', 'required', 'file', 'mimes:xlsx,xls', 'max:5120'],
            'reemplazar' => ['nullable', 'boolean'],
        ], [
            'archivo.required' => 'Seleccione el archivo Excel con las actividades.',
            'archivo.mimes' => 'El archivo debe ser un Excel (.xlsx o .xls). Use la plantilla.',
            'archivo.max' => 'El archivo no debe pesar más de 5 MB.',
        ]);

        $hojas = Excel::toArray(new LecturaExcel(), $request->file('archivo'));
        $filas = $hojas[0] ?? [];
        $fases = $proyecto->fases()->pluck('id', 'orden');
        $equipo = $proyecto->integrantes()->with('usuario:id,username,email')->get()
            ->flatMap(fn ($i) => [mb_strtolower((string) $i->usuario?->username) => $i->user_id, mb_strtolower((string) $i->usuario?->email) => $i->user_id])
            ->filter();
        $errores = [];
        $nuevas = [];

        foreach (array_slice($filas, 1, null, true) as $indice => $celdas) {
            $numero = $indice + 1;
            [$fase, $nombre, $hito, $inicio, $fin, $responsable, $avance, $descripcion] = array_pad(array_map(fn ($v) => is_string($v) ? trim($v) : $v, $celdas), 8, null);
            if (collect([$fase, $nombre, $inicio, $fin, $responsable])->every(fn ($v) => $v === null || $v === '')) {
                continue; // fila vacia
            }
            if (is_string($nombre) && str_starts_with(mb_strtolower($nombre), 'ejemplo:')) {
                continue; // fila de ejemplo de la plantilla
            }

            $problemas = [];
            if (! isset($fases[(int) $fase])) {
                $problemas[] = 'la fase debe ser un número del 1 al '.$fases->count();
            }
            if (mb_strlen((string) $nombre) < 3 || mb_strlen((string) $nombre) > 200) {
                $problemas[] = 'el nombre debe tener entre 3 y 200 caracteres';
            }
            $esHito = in_array(mb_strtolower((string) $hito), ['si', 'sí', 's', '1', 'x', 'true'], true);
            $fInicio = $this->fechaExcel($inicio);
            $fFin = $esHito ? $fInicio : $this->fechaExcel($fin);
            if (! $fInicio) {
                $problemas[] = 'la fecha de inicio no es válida (use dd/mm/aaaa)';
            }
            if (! $esHito && ! $fFin) {
                $problemas[] = 'la fecha de fin no es válida (use dd/mm/aaaa)';
            }
            if ($fInicio && $fFin && $fFin->lt($fInicio)) {
                $problemas[] = 'el fin es anterior al inicio';
            }
            if ($fInicio && $fFin && $proyecto->fecha_inicio && $proyecto->fecha_fin
                && ($fInicio->lt($proyecto->fecha_inicio) || $fFin->gt($proyecto->fecha_fin))) {
                $problemas[] = 'las fechas están fuera del periodo del proyecto';
            }
            $responsableId = null;
            if ($responsable !== null && $responsable !== '') {
                $responsableId = $equipo[mb_strtolower((string) $responsable)] ?? null;
                if (! $responsableId) {
                    $problemas[] = 'el responsable "'.$responsable.'" no es del equipo (use su usuario o correo)';
                }
            }
            $valorAvance = ($avance === null || $avance === '') ? 0 : (is_numeric($avance) ? (int) round((float) $avance <= 1 && str_contains((string) $avance, '.') ? $avance * 100 : $avance) : -1);
            if ($valorAvance < 0 || $valorAvance > 100) {
                $problemas[] = 'el avance debe ser un número de 0 a 100';
            }

            if ($problemas) {
                $errores[] = "Fila {$numero}: ".implode('; ', $problemas).'.';
                continue;
            }
            $nuevas[] = [
                'proyecto_fase_id' => $fases[(int) $fase], 'nombre' => mb_substr((string) $nombre, 0, 200), 'es_hito' => $esHito,
                'fecha_inicio' => $fInicio->toDateString(), 'fecha_fin' => $fFin->toDateString(), 'responsable_id' => $responsableId,
                'avance' => $valorAvance, 'descripcion' => $descripcion ? mb_substr((string) $descripcion, 0, 1000) : null, 'orden' => $numero,
            ];
        }

        if ($errores) {
            throw ValidationException::withMessages(['archivo' => array_slice($errores, 0, 50)]);
        }
        if (! $nuevas) {
            throw ValidationException::withMessages(['archivo' => 'El archivo no tiene actividades. Llene la hoja "Actividades" de la plantilla.']);
        }

        $reemplazar = $request->boolean('reemplazar');
        if ($reemplazar && CronogramaReprogramacion::where('estado', 'pendiente')->whereIn('actividad_id', $proyecto->actividades()->select('id'))->exists()) {
            abort(422, 'Hay reprogramaciones pendientes. Resuélvalas antes de reemplazar el cronograma.');
        }

        DB::transaction(function () use ($proyecto, $nuevas, $reemplazar) {
            if ($reemplazar) {
                $proyecto->actividades()->get()->each->delete();
            }
            foreach ($nuevas as $datos) {
                $actividad = $proyecto->actividades()->create($datos);
                $this->avisarResponsable($actividad, null);
            }
        });
        Actividad::registrar('cronograma', 'importar', 'Importó '.count($nuevas).' actividad(es) desde Excel'.($reemplazar ? ' reemplazando el cronograma anterior' : '').' en '.$proyecto->codigo, $proyecto);

        return response()->json(['message' => count($nuevas).' actividad(es) importadas'.($reemplazar ? '; las anteriores se enviaron a la Papelera.' : '.')]);
    }

    /** Fecha desde una celda de Excel: numero de serie, d/m/aaaa, d-m-aaaa o aaaa-mm-dd (con o sin ceros). */
    private function fechaExcel(mixed $valor): ?Carbon
    {
        if ($valor === null || $valor === '') {
            return null;
        }
        if (is_numeric($valor)) {
            try {
                return Carbon::instance(ExcelDate::excelToDateTimeObject((float) $valor))->startOfDay();
            } catch (\Throwable) {
                return null;
            }
        }
        $texto = trim((string) $valor);
        $partes = match (true) {
            (bool) preg_match('#^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$#', $texto, $m) => [(int) $m[3], (int) $m[2], (int) $m[1]],
            (bool) preg_match('#^(\d{4})-(\d{1,2})-(\d{1,2})$#', $texto, $m) => [(int) $m[1], (int) $m[2], (int) $m[3]],
            default => null,
        };
        // checkdate descarta fechas imposibles como 31/02/2026.
        if (! $partes || ! checkdate($partes[1], $partes[2], $partes[0])) {
            return null;
        }

        return Carbon::create($partes[0], $partes[1], $partes[2])->startOfDay();
    }

    // ------------------------------------------------------------------

    private function avisarResponsable(CronogramaActividad $actividad, ?int $previo): void
    {
        if ($actividad->responsable_id && $actividad->responsable_id !== $previo) {
            Notificador::enviar($actividad->responsable_id, 'actividad_asignada', 'Es responsable de "'.$actividad->nombre.'"',
                $actividad->fecha_inicio->format('d/m/Y').($actividad->es_hito ? '' : ' al '.$actividad->fecha_fin->format('d/m/Y')),
                '/proyectos/'.$actividad->proyecto_id.'?pestana=cronograma', $actividad->proyecto);
        }
    }

    /** Cronograma adjunto (PDF, Excel o Project): cada envio es una nueva version. */
    public function subirAdjunto(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        if (! $this->puedeAdjuntar($proyecto, RolProyecto::contexto($proyecto, $usuario, 'proyectos'))) {
            abort(403, in_array($proyecto->estado, ['culminado', 'archivado'], true)
                ? 'El proyecto está "'.Proyecto::ESTADOS[$proyecto->estado].'": solo un administrador puede subir el cronograma adjunto.'
                : 'Solo el administrador o un '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto puede subir el cronograma adjunto.');
        }
        $request->validate(['archivo' => ['bail', 'required', 'file', 'mimes:pdf,xls,xlsx,mpp,png,jpg,jpeg', 'max:25600']], [
            'archivo.required' => 'Seleccione el archivo. Si lo eligió, puede que supere el tamaño que acepta el servidor ('.Archivos::limiteServidor().').',
            'archivo.uploaded' => 'El servidor rechazó el archivo: supera el tamaño máximo que acepta ('.Archivos::limiteServidor().').',
            'archivo.mimes' => 'Tipo de archivo no permitido. Use PDF, Excel, Project (MPP) o imagen (JPG, PNG).',
            'archivo.max' => 'El archivo no debe pesar más de 25 MB.',
        ]);

        $archivo = Archivos::guardar($request->file('archivo'), $proyecto, 'cronograma', "proyectos/{$proyecto->id}/cronograma");

        return response()->json(['message' => "Cronograma adjunto guardado (v{$archivo->version})."], 201);
    }

    /** Descarga la version vigente del cronograma adjunto o la indicada (?version=2). */
    public function descargarAdjunto(Request $request, Proyecto $proyecto): BinaryFileResponse
    {
        AccesoProyectos::verificar($proyecto, $request->user());
        $adjuntos = $this->adjuntos($proyecto);
        $archivo = $request->filled('version') ? $adjuntos->firstWhere('version', $request->integer('version')) : $adjuntos->first();
        if (! $archivo) {
            abort(404, 'El cronograma adjunto no existe o está en la Papelera.');
        }

        return Archivos::descargar($archivo, 'Cronograma - '.$proyecto->codigo.' - v'.$archivo->version);
    }

    private function adjuntos(Proyecto $proyecto)
    {
        return Archivo::with('autor:id,nombres,apellidos')
            ->where('archivable_type', Proyecto::class)->where('archivable_id', $proyecto->id)->where('categoria', 'cronograma')
            ->orderByDesc('version')->get();
    }

    /** Administrador y jefes; en un proyecto culminado o archivado, solo el administrador (decision D5). */
    private function puedeAdjuntar(Proyecto $proyecto, array $ctx): bool
    {
        if ($ctx['gestiona'] && $ctx['rol'] === 'administrador') {
            return true;
        }

        return $ctx['gestiona'] && ! in_array($proyecto->estado, ['culminado', 'archivado'], true);
    }

    private function exigirGestion(Proyecto $proyecto, User $usuario): void
    {
        AccesoProyectos::verificar($proyecto, $usuario);
        if (! RolProyecto::contexto($proyecto, $usuario, 'proyectos')['gestiona']) {
            abort(403, 'Solo el administrador o un '.mb_strtolower(etiqueta('rol.jefe')).' del proyecto puede cambiar el cronograma.');
        }
        RolProyecto::exigirEstado($proyecto, ['borrador', 'en_ejecucion'], 'su cronograma ya no se puede cambiar.');
    }

    private function validar(Request $request, Proyecto $proyecto): array
    {
        $integrantes = $proyecto->integrantes()->pluck('user_id')->all();
        if ($request->boolean('es_hito')) {
            $request->merge(['fecha_fin' => $request->input('fecha_inicio')]);
        }

        $datos = $request->validate([
            'proyecto_fase_id' => ['required', 'integer', Rule::exists('proyecto_fases', 'id')->where('proyecto_id', $proyecto->id)->whereNull('deleted_at')],
            'nombre' => ['required', 'string', 'min:3', 'max:200'],
            'descripcion' => ['nullable', 'string', 'max:1000'],
            'es_hito' => ['required', 'boolean'],
            'fecha_inicio' => ['required', 'date'],
            'fecha_fin' => [Rule::requiredIf(! $request->boolean('es_hito')), 'nullable', 'date', 'after_or_equal:fecha_inicio'],
            'responsable_id' => ['nullable', 'integer', Rule::in($integrantes)],
            'avance' => ['nullable', 'integer', 'between:0,100'],
            'orden' => ['nullable', 'integer', 'min:0', 'max:9999'],
        ], [
            'proyecto_fase_id.exists' => 'La fase no pertenece a este proyecto.',
            'fecha_fin.after_or_equal' => 'La fecha de fin no puede ser anterior a la de inicio.',
            'responsable_id.in' => 'El responsable debe ser parte del equipo del proyecto.',
        ], [
            'proyecto_fase_id' => 'fase', 'nombre' => 'nombre de la actividad', 'fecha_inicio' => 'fecha de inicio', 'fecha_fin' => 'fecha de fin',
        ]);

        // Un hito es una fecha: inicio y fin iguales.
        if ($datos['es_hito']) {
            $datos['fecha_fin'] = $datos['fecha_inicio'];
        }
        $this->validarPeriodo($proyecto, $datos['fecha_inicio'], $datos['fecha_fin'], 'fecha_inicio');
        $datos['avance'] ??= 0;
        $datos['orden'] ??= 0;

        return $datos;
    }

    /** Las fechas deben estar dentro del periodo del proyecto. */
    private function validarPeriodo(Proyecto $proyecto, string $inicio, string $fin, string $campo): void
    {
        if (! $proyecto->fecha_inicio || ! $proyecto->fecha_fin) {
            return;
        }
        if (Carbon::parse($inicio)->lt($proyecto->fecha_inicio) || Carbon::parse($fin)->gt($proyecto->fecha_fin)) {
            throw ValidationException::withMessages([$campo => 'Las fechas deben estar dentro del periodo del proyecto ('
                .$proyecto->fecha_inicio->format('d/m/Y').' al '.$proyecto->fecha_fin->format('d/m/Y').').']);
        }
    }
}
