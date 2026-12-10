<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Catalogo;
use App\Models\Entidad;
use App\Models\Proyecto;
use App\Rules\RucValido;
use App\Services\ConsultaExterna;
use App\Traits\ValidaUnicidad;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class EntidadController extends Controller
{
    use ValidaUnicidad;

    public function index(Request $request): JsonResponse
    {
        $porPagina = min(max((int) $request->input('por_pagina', 15), 5), 100);

        $pagina = Entidad::with(['tipo:id,nombre', 'sector:id,nombre', 'distrito.provincia', 'distrito.departamento', 'contactoPrincipal'])
            ->withCount('contactos')
            ->when($request->filled('q'), function ($q) use ($request) {
                $texto = '%'.trim($request->input('q')).'%';
                $q->where(fn ($w) => $w->where('razon_social', 'like', $texto)
                    ->orWhere('nombre_comercial', 'like', $texto)
                    ->orWhere('ruc', 'like', $texto));
            })
            ->when($request->filled('tipo_entidad_id'), fn ($q) => $q->where('tipo_entidad_id', $request->integer('tipo_entidad_id')))
            ->when($request->filled('sector_id'), fn ($q) => $q->where('sector_id', $request->integer('sector_id')))
            ->when($request->filled('departamento_id'), fn ($q) => $q->whereHas('distrito', fn ($d) => $d->where('departamento_id', $request->input('departamento_id'))))
            ->when(in_array($request->input('activo'), ['1', '0'], true), fn ($q) => $q->where('activo', $request->input('activo') === '1'))
            ->orderBy('razon_social')
            ->paginate($porPagina);

        $pagina->getCollection()->transform(fn (Entidad $e) => $this->formato($e));

        return response()->json($pagina);
    }

    public function show(Entidad $entidad): JsonResponse
    {
        $entidad->load(['tipo:id,nombre', 'sector:id,nombre', 'distrito.provincia', 'distrito.departamento', 'contactoPrincipal'])
            ->loadCount('contactos');

        return response()->json($this->formato($entidad, true));
    }

    public function store(Request $request): JsonResponse
    {
        [$datos, $contactos] = $this->validar($request);
        $this->validarRucUnico($datos['ruc']);

        $entidad = DB::transaction(function () use ($datos, $contactos) {
            $entidad = Entidad::create($datos);
            $this->sincronizarContactos($entidad, $contactos);

            return $entidad;
        });

        return response()->json([
            'message' => 'Entidad registrada correctamente.',
            'entidad' => $this->formato($entidad->fresh(['tipo', 'sector', 'distrito.provincia', 'distrito.departamento', 'contactoPrincipal'])->loadCount('contactos'), true),
        ], 201);
    }

    public function update(Request $request, Entidad $entidad): JsonResponse
    {
        [$datos, $contactos] = $this->validar($request, $entidad);
        $this->validarRucUnico($datos['ruc'], $entidad->id);

        DB::transaction(function () use ($entidad, $datos, $contactos) {
            $entidad->update($datos);
            $this->sincronizarContactos($entidad, $contactos);
        });

        return response()->json([
            'message' => 'Entidad actualizada correctamente.',
            'entidad' => $this->formato($entidad->fresh(['tipo', 'sector', 'distrito.provincia', 'distrito.departamento', 'contactoPrincipal'])->loadCount('contactos'), true),
        ]);
    }

    public function destroy(Entidad $entidad): JsonResponse
    {
        $proyectos = Proyecto::where('entidad_id', $entidad->id)->count();
        if ($proyectos > 0) {
            abort(422, "No se puede enviar a la Papelera porque tiene {$proyectos} proyecto(s). Puede marcarla como inactiva para que no se elija en proyectos nuevos.");
        }

        $entidad->delete();

        return response()->json(['message' => 'La entidad se envió a la Papelera. Sus contactos se conservan y vuelven a verse al restaurarla.']);
    }

    /** Busca el RUC en SUNAT (si la consulta esta activa) y avisa si ya esta registrado. */
    public function consultarRuc(Request $request): JsonResponse
    {
        $ruc = (string) $request->input('ruc');
        Validator::make(['ruc' => $ruc], ['ruc' => ['required', new RucValido()]], [], ['ruc' => 'RUC'])->validate();
        $this->validarRucUnico($ruc, $request->integer('ignorar_id') ?: null);

        return response()->json([
            'message' => 'Datos obtenidos de SUNAT. Revíselos antes de guardar.',
            'datos' => ConsultaExterna::ruc($ruc),
        ]);
    }

    /** @return array{0: array, 1: array} datos de la entidad y lista de contactos */
    private function validar(Request $request, ?Entidad $entidad = null): array
    {
        $tipos = Catalogo::where('codigo', 'tipos_entidad')->value('id');
        $sectores = Catalogo::where('codigo', 'sectores')->value('id');
        $telefono = ['nullable', 'string', 'max:20', 'regex:/^[0-9 +()-]+$/'];

        $validado = $request->validate([
            'ruc' => ['required', 'string', new RucValido()],
            'razon_social' => ['required', 'string', 'max:200'],
            'nombre_comercial' => ['nullable', 'string', 'max:200'],
            'tipo_entidad_id' => ['required', 'integer', Rule::exists('catalogo_items', 'id')->where('catalogo_id', $tipos)->whereNull('deleted_at')],
            'sector_id' => ['nullable', 'integer', Rule::exists('catalogo_items', 'id')->where('catalogo_id', $sectores)->whereNull('deleted_at')],
            'direccion' => ['nullable', 'string', 'max:255'],
            'distrito_id' => ['nullable', 'string', 'size:6', Rule::exists('distritos', 'id')],
            'telefono' => $telefono,
            'email' => ['nullable', 'email', 'max:150'],
            'pagina_web' => ['nullable', 'string', 'max:200'],
            'observaciones' => ['nullable', 'string', 'max:2000'],
            'activo' => ['required', 'boolean'],
            'contactos' => ['present', 'array', 'max:20'],
            'contactos.*.id' => ['nullable', 'integer'],
            'contactos.*.nombres' => ['required', 'string', 'max:150'],
            'contactos.*.cargo' => ['nullable', 'string', 'max:120'],
            'contactos.*.email' => ['nullable', 'email', 'max:150'],
            'contactos.*.celular' => $telefono,
            'contactos.*.telefono' => $telefono,
            'contactos.*.es_principal' => ['required', 'boolean'],
        ], [
            'tipo_entidad_id.exists' => 'El tipo de entidad seleccionado no existe o fue eliminado.',
            'sector_id.exists' => 'El sector seleccionado no existe o fue eliminado.',
            'distrito_id.exists' => 'Seleccione un distrito de la lista.',
            'contactos.*.nombres.required' => 'Ingrese los nombres de cada contacto.',
            'contactos.*.email.email' => 'El correo de un contacto no es válido.',
            'contactos.*.celular.regex' => 'El celular de un contacto solo puede tener números y + ( ) -.',
            'contactos.*.telefono.regex' => 'El teléfono de un contacto solo puede tener números y + ( ) -.',
            'telefono.regex' => 'El teléfono solo puede tener números y + ( ) -.',
        ], [
            'ruc' => etiqueta('campo.ruc'),
            'razon_social' => mb_strtolower(etiqueta('campo.razon_social')),
            'nombre_comercial' => mb_strtolower(etiqueta('campo.nombre_comercial')),
            'tipo_entidad_id' => mb_strtolower(etiqueta('campo.tipo_entidad')),
            'sector_id' => mb_strtolower(etiqueta('campo.sector')),
            'direccion' => mb_strtolower(etiqueta('campo.direccion')),
            'distrito_id' => mb_strtolower(etiqueta('campo.ubicacion')),
            'email' => 'correo',
            'pagina_web' => mb_strtolower(etiqueta('campo.pagina_web')),
            'contactos' => mb_strtolower(etiqueta('termino.contacto', 'plural')),
        ]);

        $contactos = $validado['contactos'];
        unset($validado['contactos']);

        if (collect($contactos)->where('es_principal', true)->count() > 1) {
            throw ValidationException::withMessages(['contactos' => 'Solo puede marcar un contacto como principal.']);
        }
        // Si hay contactos y ninguno es principal, el primero lo es.
        if ($contactos && ! collect($contactos)->contains('es_principal', true)) {
            $contactos[0]['es_principal'] = true;
        }

        $ids = collect($contactos)->pluck('id')->filter();
        if ($ids->isNotEmpty()) {
            $propios = $entidad ? $entidad->contactos()->whereIn('id', $ids)->count() : 0;
            if ($propios !== $ids->count()) {
                throw ValidationException::withMessages(['contactos' => 'Uno de los contactos no pertenece a esta entidad. Recargue la página e intente de nuevo.']);
            }
        }

        return [$validado, $contactos];
    }

    private function validarRucUnico(string $ruc, ?int $ignorarId = null): void
    {
        $this->validarUnicos(Entidad::class, [
            'ruc' => ['condiciones' => ['ruc' => $ruc], 'nombre' => 'RUC'],
        ], 'entidades', 'una entidad', $ignorarId);
    }

    /** Crea, actualiza y envia a la Papelera los contactos segun la lista recibida. */
    private function sincronizarContactos(Entidad $entidad, array $contactos): void
    {
        $recibidos = collect($contactos)->pluck('id')->filter()->all();

        $entidad->contactos()->whereNotIn('id', $recibidos)->get()->each->delete();

        foreach ($contactos as $c) {
            $datos = collect($c)->only(['nombres', 'cargo', 'email', 'celular', 'telefono', 'es_principal'])->all();
            if (! empty($c['id'])) {
                $entidad->contactos()->find($c['id'])?->update($datos);
            } else {
                $entidad->contactos()->create($datos);
            }
        }
    }

    private function formato(Entidad $e, bool $conContactos = false): array
    {
        $datos = [
            'id' => $e->id,
            'ruc' => $e->ruc,
            'razon_social' => $e->razon_social,
            'nombre_comercial' => $e->nombre_comercial,
            'tipo_entidad_id' => $e->tipo_entidad_id,
            'tipo_entidad' => $e->tipo?->nombre,
            'sector_id' => $e->sector_id,
            'sector' => $e->sector?->nombre,
            'direccion' => $e->direccion,
            'distrito_id' => $e->distrito_id,
            'ubicacion' => $e->distrito?->ubicacionCompleta(),
            'telefono' => $e->telefono,
            'email' => $e->email,
            'pagina_web' => $e->pagina_web,
            'observaciones' => $e->observaciones,
            'activo' => $e->activo,
            'contactos_count' => $e->contactos_count ?? 0,
            'contacto_principal' => $e->contactoPrincipal ? $e->contactoPrincipal->only(['nombres', 'cargo', 'email', 'celular']) : null,
            'created_at' => $e->created_at?->format('Y-m-d H:i:s'),
        ];

        if ($conContactos) {
            $datos['contactos'] = $e->contactos()->with('perfilContraparte.usuario:id,username,estado')->orderByDesc('es_principal')->orderBy('nombres')->get()
                ->map(fn ($c) => [
                    ...$c->only(['id', 'nombres', 'cargo', 'email', 'celular', 'telefono', 'es_principal']),
                    // Cuenta de contraparte del contacto (modulo contraparte).
                    'acceso' => ($u = $c->perfilContraparte?->usuario)
                        ? ['user_id' => $u->id, 'username' => $u->username, 'activo' => $u->estado === 'activo'] : null,
                ])->values();
        }

        return $datos;
    }
}
