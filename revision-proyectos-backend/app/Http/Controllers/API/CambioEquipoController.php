<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\CambioEquipo;
use App\Models\Proyecto;
use App\Models\ProyectoIntegrante;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Actividad;
use App\Services\CambiosEquipo;
use App\Services\EquipoProyecto;
use App\Services\FlujoEntregables;
use App\Services\Notificador;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Cambios de equipo con solicitud y aprobacion (F9):
 *  - el jefe principal pide un alta, baja, reemplazo o cambio de cargo con motivo y fecha efectiva;
 *  - el administrador la aprueba (se aplica al equipo) o la rechaza con un comentario;
 *  - quien la pidio puede anularla mientras este pendiente.
 * Tambien devuelve el historial de participacion (quien estuvo, con que cargo, desde y hasta).
 */
class CambioEquipoController extends Controller
{
    public function index(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);

        $cambios = CambioEquipo::with(['usuario:id,nombres,apellidos', 'reemplazado:id,nombres,apellidos', 'solicitante:id,nombres,apellidos', 'resolutor:id,nombres,apellidos'])
            ->where('proyecto_id', $proyecto->id)
            ->orderByRaw("CASE WHEN estado = 'pendiente' THEN 0 ELSE 1 END")->orderByDesc('id')->limit(200)->get();

        $participacion = ProyectoIntegrante::withTrashed()->with('usuario:id,nombres,apellidos')
            ->where('proyecto_id', $proyecto->id)
            ->orderByRaw('CASE WHEN deleted_at IS NULL THEN 0 ELSE 1 END')->orderBy('desde')->orderBy('id')->get()
            ->map(fn (ProyectoIntegrante $i) => [
                'id' => $i->id,
                'nombre' => $i->usuario?->nombre_completo,
                'cargo_nombre' => ProyectoIntegrante::nombreCargo($i->cargo),
                'desde' => $i->desde?->format('Y-m-d'),
                'hasta' => $i->hasta?->format('Y-m-d'),
                'vigente' => ! $i->trashed(),
            ]);

        // Personas que pueden entrar al equipo (solo para quien pide cambios): nombre y nada mas.
        $solicita = $this->puedeSolicitar($proyecto, $usuario);
        $personas = fn (string $slug) => $solicita
            ? User::where('estado', 'activo')->visiblesPara($usuario)->whereHas('roles', fn ($r) => $r->where('slug', $slug))->orderBy('apellidos')->get(['id', 'nombres', 'apellidos'])
                ->map(fn (User $u) => ['id' => $u->id, 'nombre' => $u->nombre_completo])->values()
            : [];

        return response()->json([
            'candidatos' => ['jefes' => $personas('jefe'), 'consultores' => $personas('consultor')],
            'cambios' => $cambios->map(fn (CambioEquipo $c) => $this->formato($c, $usuario))->values(),
            'participacion' => $participacion->values(),
            'tipos' => collect(CambioEquipo::TIPOS)->map(fn ($n, $v) => ['valor' => $v, 'nombre' => $n])->values(),
            'cargos' => collect(ProyectoIntegrante::CARGOS)->map(fn ($c, $v) => ['valor' => $v, 'nombre' => ProyectoIntegrante::nombreCargo($v), 'tipo' => $c[0]])->values(),
            'permisos' => [
                'solicitar' => $solicita,
                'resolver' => $this->esAdministrador($usuario),
            ],
        ]);
    }

    public function store(Request $request, Proyecto $proyecto): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($proyecto, $usuario);
        if (! $this->puedeSolicitar($proyecto, $usuario)) {
            abort(403, $this->estadoAbierto($proyecto)
                ? 'Solo el '.mb_strtolower(etiqueta('cargo.jefe_principal')).' puede pedir cambios de equipo. El administrador los hace directamente con "Editar equipo".'
                : 'El proyecto está "'.Proyecto::ESTADOS[$proyecto->estado].'": su equipo ya no se puede cambiar.');
        }

        $datos = $this->validar($request);
        $abierta = CambioEquipo::where('proyecto_id', $proyecto->id)->where('estado', 'pendiente')
            ->where(fn ($q) => $q->whereIn('user_id', array_filter([$datos['user_id'], $datos['reemplaza_user_id'] ?? null]))
                ->orWhereIn('reemplaza_user_id', array_filter([$datos['user_id'], $datos['reemplaza_user_id'] ?? null])))
            ->exists();
        if ($abierta) {
            abort(422, 'Ya hay una solicitud pendiente para esa persona. Espere a que se resuelva o anúlela.');
        }

        // Se valida que el cambio sea posible con el equipo de hoy (se vuelve a validar al aprobar).
        EquipoProyecto::validar(CambiosEquipo::resultado($proyecto, $datos), $proyecto->estado !== 'borrador');

        $cambio = CambioEquipo::create([...$datos, 'proyecto_id' => $proyecto->id, 'estado' => 'pendiente', 'created_by' => $usuario->id]);
        $cambio->load(['usuario', 'reemplazado']);
        Actividad::registrar('proyectos', 'solicitar_cambio_equipo', 'Pidió el '.$cambio->descripcion().' en '.$proyecto->codigo.'. Motivo: '.$cambio->motivo, $proyecto);
        Notificador::enviar(Notificador::administradores(), 'equipo_cambio_solicitado', 'Piden un cambio de equipo en '.$proyecto->codigo,
            ucfirst($cambio->descripcion()).'. Motivo: '.$cambio->motivo, '/proyectos/'.$proyecto->id.'?pestana=equipo', $proyecto);

        return response()->json(['message' => 'Solicitud enviada. Un administrador la revisará.'], 201);
    }

    /** El administrador aprueba (se aplica al equipo) o rechaza. */
    public function resolver(Request $request, CambioEquipo $cambio): JsonResponse
    {
        $usuario = $request->user();
        $proyecto = $cambio->proyecto;
        AccesoProyectos::exigirAdministracion($usuario);
        if (! $this->esAdministrador($usuario)) {
            abort(403, 'Necesita permiso para editar proyectos.');
        }
        if ($cambio->estado !== 'pendiente') {
            abort(422, 'La solicitud ya fue '.mb_strtolower(CambioEquipo::ESTADOS[$cambio->estado]).'.');
        }

        $datos = $request->validate([
            'estado' => ['required', Rule::in(['aprobado', 'rechazado'])],
            'comentario' => [Rule::requiredIf($request->input('estado') === 'rechazado'), 'nullable', 'string', 'max:500'],
        ], ['comentario.required' => 'Indique por qué rechaza la solicitud.'], ['comentario' => 'comentario']);

        if ($datos['estado'] === 'aprobado') {
            if (! $this->estadoAbierto($proyecto)) {
                abort(422, 'El proyecto está "'.Proyecto::ESTADOS[$proyecto->estado].'": su equipo ya no se puede cambiar. Rechace la solicitud.');
            }
            // El equipo pudo cambiar desde que se pidio: se recalcula con el de hoy.
            $equipo = EquipoProyecto::validar(CambiosEquipo::resultado($proyecto, $cambio->only(['tipo', 'user_id', 'reemplaza_user_id', 'cargo'])),
                $proyecto->estado !== 'borrador');
            DB::transaction(function () use ($proyecto, $equipo, $cambio) {
                $fecha = $cambio->fecha_efectiva->isFuture() ? now()->toDateString() : $cambio->fecha_efectiva->toDateString();
                EquipoProyecto::sincronizar($proyecto, $equipo, $fecha);
                FlujoEntregables::asegurarProyecto($proyecto);
                FlujoEntregables::sincronizarAsignados($proyecto);
            });
        }

        $cambio->update([
            'estado' => $datos['estado'],
            'comentario' => $datos['comentario'] ?? null,
            'resuelto_por' => $usuario->id,
            'resuelto_at' => now(),
        ]);
        $texto = $datos['estado'] === 'aprobado' ? 'Aprobó' : 'Rechazó';
        Actividad::registrar('proyectos', 'resolver_cambio_equipo', $texto.' el '.$cambio->descripcion().' en '.$proyecto->codigo
            .(! empty($datos['comentario']) ? '. Comentario: '.$datos['comentario'] : ''), $proyecto);
        Notificador::enviar($cambio->created_by, 'equipo_cambio_resuelto',
            ($datos['estado'] === 'aprobado' ? 'Aprobaron' : 'Rechazaron').' su pedido de cambio de equipo en '.$proyecto->codigo,
            ucfirst($cambio->descripcion()).(! empty($datos['comentario']) ? '. '.$datos['comentario'] : ''), '/proyectos/'.$proyecto->id.'?pestana=equipo', $proyecto);

        return response()->json(['message' => $datos['estado'] === 'aprobado'
            ? 'Solicitud aprobada: el equipo ya se actualizó. Si entró un nuevo '.mb_strtolower(etiqueta('rol.jefe')).', deberá declarar si tiene conflicto de interés.'
            : 'Solicitud rechazada. Se avisó a quien la pidió.']);
    }

    /** Quien la pidio la retira mientras este pendiente. */
    public function anular(Request $request, CambioEquipo $cambio): JsonResponse
    {
        $usuario = $request->user();
        AccesoProyectos::verificar($cambio->proyecto, $usuario);
        if ($cambio->created_by !== $usuario->id) {
            abort(403, 'Solo quien pidió el cambio puede anularlo.');
        }
        if ($cambio->estado !== 'pendiente') {
            abort(422, 'La solicitud ya fue '.mb_strtolower(CambioEquipo::ESTADOS[$cambio->estado]).'.');
        }

        $cambio->update(['estado' => 'anulado', 'resuelto_por' => $usuario->id, 'resuelto_at' => now()]);
        Actividad::registrar('proyectos', 'anular_cambio_equipo', 'Anuló su pedido de '.$cambio->descripcion().' en '.$cambio->proyecto->codigo, $cambio->proyecto);

        return response()->json(['message' => 'Solicitud anulada.']);
    }

    private function validar(Request $request): array
    {
        $tipo = $request->input('tipo');
        $cargos = array_keys(ProyectoIntegrante::CARGOS);

        $datos = $request->validate([
            'tipo' => ['required', Rule::in(array_keys(CambioEquipo::TIPOS))],
            'user_id' => ['required', 'integer', Rule::exists('users', 'id')->whereNull('deleted_at')],
            'reemplaza_user_id' => [Rule::requiredIf($tipo === 'reemplazo'), 'nullable', 'integer', 'different:user_id'],
            'cargo' => [Rule::requiredIf(in_array($tipo, ['alta', 'cambio_cargo'], true)), 'nullable', Rule::in($cargos)],
            'fecha_efectiva' => ['required', 'date', 'after_or_equal:'.now()->subDays(60)->toDateString()],
            'motivo' => ['required', 'string', 'min:10', 'max:1000'],
        ], [
            'user_id.required' => 'Elija a la persona.',
            'reemplaza_user_id.required' => 'Elija a la persona que sale.',
            'reemplaza_user_id.different' => 'La persona que entra debe ser distinta de la que sale.',
            'cargo.required' => 'Elija el cargo.',
            'fecha_efectiva.after_or_equal' => 'La fecha efectiva no puede ser de hace más de 60 días.',
            'motivo.min' => 'Explique el motivo en al menos 10 caracteres.',
        ], ['fecha_efectiva' => 'fecha efectiva', 'motivo' => 'motivo']);

        // En baja el cargo no aplica; en reemplazo se hereda el de quien sale.
        if (in_array($datos['tipo'], ['baja', 'reemplazo'], true)) {
            $datos['cargo'] = null;
        }
        if ($datos['tipo'] !== 'reemplazo') {
            $datos['reemplaza_user_id'] = null;
        }

        return $datos;
    }

    private function formato(CambioEquipo $c, User $usuario): array
    {
        return [
            'id' => $c->id,
            'tipo' => $c->tipo,
            'tipo_nombre' => CambioEquipo::TIPOS[$c->tipo] ?? $c->tipo,
            'descripcion' => ucfirst($c->descripcion()),
            'fecha_efectiva' => $c->fecha_efectiva?->format('Y-m-d'),
            'motivo' => $c->motivo,
            'estado' => $c->estado,
            'estado_nombre' => CambioEquipo::ESTADOS[$c->estado] ?? $c->estado,
            'solicitante' => $c->solicitante?->nombre_completo,
            'solicitado_at' => $c->created_at?->format('Y-m-d H:i:s'),
            'resolutor' => $c->resolutor?->nombre_completo,
            'resuelto_at' => $c->resuelto_at?->format('Y-m-d H:i:s'),
            'comentario' => $c->comentario,
            'puede_anular' => $c->estado === 'pendiente' && $c->created_by === $usuario->id,
        ];
    }

    private function estadoAbierto(Proyecto $proyecto): bool
    {
        return in_array($proyecto->estado, ['borrador', 'en_ejecucion', 'suspendido'], true);
    }

    private function esAdministrador(User $usuario): bool
    {
        return $usuario->puede('proyectos', 'editar') && AccesoProyectos::veTodos($usuario);
    }

    private function puedeSolicitar(Proyecto $proyecto, User $usuario): bool
    {
        return $this->estadoAbierto($proyecto) && ! AccesoProyectos::veTodos($usuario) && FlujoEntregables::esJefePrincipal($proyecto, $usuario);
    }
}
