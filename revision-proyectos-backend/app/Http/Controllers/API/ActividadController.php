<?php

namespace App\Http\Controllers\API;

use App\Exports\ReporteExport;
use App\Http\Controllers\Controller;
use App\Models\Modulo;
use App\Models\RegistroActividad;
use App\Models\User;
use App\Services\Actividad;
use App\Services\Configuracion;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Maatwebsite\Excel\Facades\Excel;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Historial de actividad: solo lectura. El superadministrador puede ocultar registros a los
 * demas perfiles (no se borran) y volver a mostrarlos.
 */
class ActividadController extends Controller
{
    private const ACCIONES = [
        'crear' => 'Creación',
        'editar' => 'Edición',
        'eliminar' => 'Envío a Papelera',
        'restaurar' => 'Restauración',
        'login' => 'Inicio de sesión',
        'logout' => 'Cierre de sesión',
        'bloqueo' => 'Bloqueo de cuenta',
        'desbloquear' => 'Desbloqueo de cuenta',
        'cambiar_password' => 'Cambio de contraseña',
        'cambiar_correo' => 'Cambio de correo',
        'modulos' => 'Cambio de módulos opcionales',
        'restablecer_password' => 'Restablecimiento de contraseña',
        'cambiar_perfil' => 'Cambio de perfil',
        'asignar_roles' => 'Asignación de perfiles',
        'permisos' => 'Cambio de permisos',
        'prueba' => 'Correo de prueba',
        'copia_completa' => 'Descarga de copia completa',
        '2fa' => 'Ingreso con código de recuperación',
        '2fa_activar' => 'Activación de verificación en dos pasos',
        '2fa_desactivar' => 'Desactivación de verificación en dos pasos',
        '2fa_codigos' => 'Nuevos códigos de recuperación',
        '2fa_restablecer' => 'Restablecimiento de verificación en dos pasos',
        'ingresar_como' => 'Inicio de sesión de soporte',
        'soporte_fin' => 'Fin de sesión de soporte',
        'recuperar' => 'Pedido de recuperación de contraseña',
        'restablecer' => 'Contraseña restablecida por correo',
        'politica' => 'Cambio de política de seguridad',
        'cerrar_sesion' => 'Cierre de sesión por un administrador',
        'ocultar' => 'Ocultamiento de registros del historial',
        'mostrar' => 'Registros del historial mostrados de nuevo',
        'exportar' => 'Exportación a Excel',
        'importar' => 'Importación desde Excel',
        'politica_aceptada' => 'Aceptación de la política de privacidad',
        'bloqueo_ip' => 'Bloqueo automático de IP',
    ];

    /** Maximo de registros por exportacion a Excel. */
    private const MAX_EXPORTAR = 10000;

    /** Maximo de registros por cada pedido de ocultar o mostrar. */
    private const MAXIMO_POR_PEDIDO = 200;

    public function index(Request $request): JsonResponse
    {
        $porPagina = min(max((int) $request->input('por_pagina', 20), 5), 100);
        $modulos = $this->nombresModulos();

        $pagina = $this->consulta($request)
            ->with(['usuario:id,nombres,apellidos,username', 'rol:id,nombre,etiqueta_clave', 'soporte:id,nombres,apellidos', 'ocultador:id,nombres,apellidos'])
            ->paginate($porPagina);

        $pagina->getCollection()->transform(fn (RegistroActividad $r) => [
            'id' => $r->id,
            'fecha' => $r->created_at?->format('Y-m-d H:i:s'),
            'usuario' => $r->usuario ? $r->usuario->nombre_completo : 'Sistema',
            'username' => $r->usuario?->username,
            'rol' => $r->rol?->nombre_visible,
            'soporte_por' => $r->soporte?->nombre_completo,
            'ip' => $r->ip,
            'modulo' => $r->modulo,
            'modulo_nombre' => $modulos[$r->modulo] ?? ucfirst($r->modulo),
            'accion' => $r->accion,
            'accion_nombre' => self::ACCIONES[$r->accion] ?? ucfirst(str_replace('_', ' ', $r->accion)),
            'descripcion' => $r->descripcion,
            'tiene_detalle' => ! empty($r->valores_anteriores) || ! empty($r->valores_nuevos),
            ...$this->ocultamiento($r),
        ]);

        return response()->json($pagina);
    }

    /**
     * Exporta a Excel los registros con los filtros aplicados (hasta MAX_EXPORTAR filas).
     * Usa la misma regla de visibilidad: quien no es superadministrador no exporta lo oculto ni lo del superadministrador.
     */
    public function exportar(Request $request): BinaryFileResponse
    {
        $consulta = $this->consulta($request);
        $total = (clone $consulta)->count();
        $modulos = $this->nombresModulos();
        $esSuperadmin = (bool) $request->user()->es_superadmin;

        $filas = $consulta->with(['usuario:id,nombres,apellidos,username', 'rol:id,nombre,etiqueta_clave', 'soporte:id,nombres,apellidos'])
            ->limit(self::MAX_EXPORTAR)->get()
            ->map(fn (RegistroActividad $r) => [
                'fecha' => $r->created_at?->format('Y-m-d H:i:s'),
                'usuario' => $r->usuario ? $r->usuario->nombre_completo : 'Sistema',
                'rol' => $r->rol?->nombre_visible,
                'soporte' => $r->soporte?->nombre_completo,
                'modulo' => $modulos[$r->modulo] ?? ucfirst($r->modulo),
                'accion' => self::ACCIONES[$r->accion] ?? ucfirst(str_replace('_', ' ', $r->accion)),
                'descripcion' => $r->descripcion,
                'ip' => $r->ip,
                ...($esSuperadmin ? ['oculto' => $r->oculto_at ? 'Sí' : 'No'] : []),
            ])->values()->all();

        $reporte = [
            'titulo' => 'Historial de actividad',
            'columnas' => [
                ['fecha', 'Fecha y hora', 'texto'], ['usuario', 'Usuario', 'texto'], ['rol', 'Perfil', 'texto'], ['soporte', 'Sesión de soporte de', 'texto'],
                ['modulo', 'Módulo', 'texto'], ['accion', 'Acción', 'texto'], ['descripcion', 'Descripción', 'texto'], ['ip', 'IP', 'texto'],
                ...($esSuperadmin ? [['oculto', 'Oculto', 'texto']] : []),
            ],
            'filas' => $filas,
        ];
        $filtros = $this->describirFiltros($request).($total > self::MAX_EXPORTAR ? ' · Se exportan los '.self::MAX_EXPORTAR.' más recientes de '.$total : '');
        $color = ltrim((string) Configuracion::valor('apariencia.color_primario', '#1d4f91'), '#');
        Actividad::registrar('actividad', 'exportar', 'Exportó a Excel el historial de actividad ('.count($filas).' registros)');

        return Excel::download(
            new ReporteExport($reporte, $filtros, now()->format('d/m/Y H:i'), preg_match('/^[0-9a-f]{6}$/i', $color) ? strtoupper($color) : '1D4F91'),
            'Historial de actividad - '.now()->format('d-m-Y').'.xlsx'
        );
    }

    /** Registros con los filtros de la pantalla y la regla de visibilidad, del mas reciente al mas antiguo. */
    private function consulta(Request $request): Builder
    {
        $request->validate([
            'desde' => ['nullable', 'date'],
            'hasta' => ['nullable', 'date', 'after_or_equal:desde'],
            'visibilidad' => ['nullable', 'in:visibles,ocultos'],
        ], [
            'hasta.after_or_equal' => 'La fecha "hasta" no puede ser anterior a la fecha "desde".',
        ]);
        $esSuperadmin = (bool) $request->user()->es_superadmin;

        return RegistroActividad::query()
            ->visiblePara($request->user())
            // Para los demas perfiles visiblePara ya deja fuera lo oculto.
            ->when($esSuperadmin && $request->input('visibilidad') === 'visibles', fn ($q) => $q->whereNull('oculto_at'))
            ->when($esSuperadmin && $request->input('visibilidad') === 'ocultos', fn ($q) => $q->whereNotNull('oculto_at'))
            ->when($request->filled('user_id'), fn ($q) => $q->where('user_id', $request->integer('user_id')))
            ->when($request->filled('modulo'), fn ($q) => $q->where('modulo', $request->input('modulo')))
            ->when($request->filled('accion'), fn ($q) => $q->where('accion', $request->input('accion')))
            ->when($request->filled('desde'), fn ($q) => $q->where('created_at', '>=', $request->date('desde')->startOfDay()))
            ->when($request->filled('hasta'), fn ($q) => $q->where('created_at', '<=', $request->date('hasta')->endOfDay()))
            ->when($request->filled('q'), fn ($q) => $q->where('descripcion', 'like', '%'.trim($request->input('q')).'%'))
            ->orderByDesc('created_at')->orderByDesc('id');
    }

    /** Texto con los filtros aplicados, para el encabezado del Excel. */
    private function describirFiltros(Request $request): string
    {
        $partes = [];
        if ($request->filled('desde') || $request->filled('hasta')) {
            $partes[] = 'Periodo: '.($request->filled('desde') ? $request->date('desde')->format('d/m/Y') : 'inicio').' al '.($request->filled('hasta') ? $request->date('hasta')->format('d/m/Y') : 'hoy');
        }
        if ($request->filled('user_id')) {
            $partes[] = 'Usuario: '.(User::withTrashed()->find($request->integer('user_id'))?->nombre_completo ?? '—');
        }
        if ($request->filled('modulo')) {
            $partes[] = 'Módulo: '.($this->nombresModulos()[$request->input('modulo')] ?? $request->input('modulo'));
        }
        if ($request->filled('accion')) {
            $partes[] = 'Acción: '.(self::ACCIONES[$request->input('accion')] ?? $request->input('accion'));
        }
        if ($request->filled('q')) {
            $partes[] = 'Búsqueda: "'.trim($request->input('q')).'"';
        }

        return $partes ? implode(' · ', $partes) : 'Sin filtros';
    }

    public function show(Request $request, RegistroActividad $registro): JsonResponse
    {
        if (! RegistroActividad::whereKey($registro->id)->visiblePara($request->user())->exists()) {
            abort(404, 'El registro no existe.');
        }
        $registro->load(['usuario:id,nombres,apellidos,username', 'rol:id,nombre,etiqueta_clave', 'soporte:id,nombres,apellidos', 'ocultador:id,nombres,apellidos']);

        return response()->json([
            'id' => $registro->id,
            'fecha' => $registro->created_at?->format('Y-m-d H:i:s'),
            'usuario' => $registro->usuario ? $registro->usuario->nombre_completo : 'Sistema',
            'rol' => $registro->rol?->nombre_visible,
            'soporte_por' => $registro->soporte?->nombre_completo,
            'ip' => $registro->ip,
            'navegador' => $registro->user_agent,
            'descripcion' => $registro->descripcion,
            'valores_anteriores' => $registro->valores_anteriores,
            'valores_nuevos' => $registro->valores_nuevos,
            ...$this->ocultamiento($registro),
        ]);
    }

    /**
     * Oculta registros a quien no es superadministrador. Exclusivo para superadministrador.
     */
    public function ocultar(Request $request): JsonResponse
    {
        $this->soloSuperadministrador($request);
        $datos = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:'.self::MAXIMO_POR_PEDIDO],
            'ids.*' => ['integer'],
            'motivo' => ['nullable', 'string', 'max:255'],
        ], $this->mensajesIds() + [
            'motivo.max' => 'El motivo no puede tener más de 255 caracteres.',
        ]);
        $motivo = trim((string) ($datos['motivo'] ?? '')) ?: null;

        $ids = RegistroActividad::whereIn('id', $datos['ids'])->whereNull('oculto_at')->pluck('id');
        if ($ids->isEmpty()) {
            abort(422, 'Los registros elegidos ya estaban ocultos o no existen.');
        }
        RegistroActividad::whereIn('id', $ids)->update([
            'oculto_at' => now(),
            'oculto_por' => $request->user()->id,
            'oculto_motivo' => $motivo,
        ]);

        Actividad::registrar('actividad', 'ocultar', 'Ocultó '.$ids->count().' registro(s) del historial de actividad'
            .($motivo ? '. Motivo: '.$motivo : ''), null, null, ['registros' => $ids->implode(', '), 'motivo' => $motivo]);

        return response()->json([
            'message' => $ids->count() === 1
                ? 'El registro quedó oculto para los demás perfiles.'
                : 'Se ocultaron '.$ids->count().' registros para los demás perfiles.',
            'ocultados' => $ids->count(),
        ]);
    }

    /**
     * Vuelve a mostrar registros ocultos. Exclusivo para superadministrador.
     */
    public function mostrar(Request $request): JsonResponse
    {
        $this->soloSuperadministrador($request);
        $datos = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:'.self::MAXIMO_POR_PEDIDO],
            'ids.*' => ['integer'],
        ], $this->mensajesIds());

        $ids = RegistroActividad::whereIn('id', $datos['ids'])->whereNotNull('oculto_at')->pluck('id');
        if ($ids->isEmpty()) {
            abort(422, 'Los registros elegidos no estaban ocultos o no existen.');
        }
        RegistroActividad::whereIn('id', $ids)->update(['oculto_at' => null, 'oculto_por' => null, 'oculto_motivo' => null]);

        Actividad::registrar('actividad', 'mostrar', 'Volvió a mostrar '.$ids->count().' registro(s) del historial de actividad',
            null, null, ['registros' => $ids->implode(', ')]);

        return response()->json([
            'message' => $ids->count() === 1
                ? 'El registro vuelve a estar visible para los demás perfiles.'
                : 'Se volvieron a mostrar '.$ids->count().' registros.',
            'mostrados' => $ids->count(),
        ]);
    }

    /** Datos del ocultamiento: solo los recibe el superadministrador. */
    private function ocultamiento(RegistroActividad $r): array
    {
        if (! request()->user()?->es_superadmin) {
            return [];
        }

        return [
            'oculto' => $r->oculto_at !== null,
            'oculto_at' => $r->oculto_at?->format('Y-m-d H:i:s'),
            'oculto_por' => $r->ocultador?->nombre_completo,
            'oculto_motivo' => $r->oculto_motivo,
        ];
    }

    private function mensajesIds(): array
    {
        return [
            'ids.required' => 'Elija al menos un registro.',
            'ids.min' => 'Elija al menos un registro.',
            'ids.max' => 'Puede elegir hasta '.self::MAXIMO_POR_PEDIDO.' registros a la vez.',
            'ids.*.integer' => 'Uno de los registros elegidos no es válido.',
        ];
    }

    private function soloSuperadministrador(Request $request): void
    {
        if (! $request->user()->es_superadmin) {
            abort(403, 'Solo el superadministrador puede ocultar o volver a mostrar registros del historial.');
        }
    }

    public function filtros(Request $request): JsonResponse
    {
        $modulos = $this->nombresModulos();

        return response()->json([
            'modulos' => RegistroActividad::query()->distinct()->orderBy('modulo')->pluck('modulo')
                ->map(fn ($m) => ['valor' => $m, 'nombre' => $modulos[$m] ?? ucfirst($m)])->values(),
            'puede_ocultar' => (bool) $request->user()->es_superadmin,
            'acciones' => collect(self::ACCIONES)->map(fn ($n, $v) => ['valor' => $v, 'nombre' => $n])->values(),
            // Los superadministradores solo aparecen en el filtro para otro superadministrador.
            'usuarios' => User::withTrashed()->when(! $request->user()->es_superadmin, fn ($q) => $q->where('es_superadmin', false))
                ->orderBy('apellidos')->get(['id', 'nombres', 'apellidos', 'username'])
                ->map(fn ($u) => ['id' => $u->id, 'nombre' => $u->nombre_completo.' ('.$u->username.')'])->values(),
        ]);
    }

    private function nombresModulos(): array
    {
        return Modulo::all()->mapWithKeys(fn ($m) => [$m->slug => $m->nombre_visible])
            ->put('seguridad', 'Seguridad')
            ->all();
    }
}
