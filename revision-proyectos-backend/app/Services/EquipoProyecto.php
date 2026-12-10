<?php

namespace App\Services;

use App\Models\Proyecto;
use App\Models\ProyectoIntegrante;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * Equipo de un proyecto: un jefe principal, opcionalmente un co-jefe, y uno o
 * mas consultores (uno de ellos principal). Al asignar un jefe se crea su
 * declaracion de conflicto de interes pendiente.
 */
class EquipoProyecto
{
    /**
     * Valida el equipo recibido. completo = exige jefe principal y al menos un consultor.
     * $equipo = ['jefe_principal_id' => ?, 'co_jefe_id' => ?, 'consultores' => [['user_id' => .., 'principal' => bool]]]
     */
    public static function validar(array $equipo, bool $completo): array
    {
        $jefe = $equipo['jefe_principal_id'] ?? null;
        $coJefe = $equipo['co_jefe_id'] ?? null;
        $consultores = collect($equipo['consultores'] ?? [])
            ->filter(fn ($c) => ! empty($c['user_id']))
            ->map(fn ($c) => ['user_id' => (int) $c['user_id'], 'principal' => (bool) ($c['principal'] ?? false)])
            ->values();
        $errores = [];

        if ($completo && ! $jefe) {
            $errores['equipo.jefe_principal_id'] = 'Asigne el '.mb_strtolower(etiqueta('cargo.jefe_principal')).'.';
        }
        if ($completo && $consultores->isEmpty()) {
            $errores['equipo.consultores'] = 'Asigne al menos un '.mb_strtolower(etiqueta('rol.consultor')).'.';
        }
        if ($jefe && $coJefe && (int) $jefe === (int) $coJefe) {
            $errores['equipo.co_jefe_id'] = 'El '.mb_strtolower(etiqueta('cargo.co_jefe')).' debe ser una persona distinta del principal.';
        }
        if ($consultores->pluck('user_id')->duplicates()->isNotEmpty()) {
            $errores['equipo.consultores'] = 'Un '.mb_strtolower(etiqueta('rol.consultor')).' está repetido.';
        }
        $jefes = array_filter([$jefe, $coJefe]);
        if (array_intersect($jefes, $consultores->pluck('user_id')->all())) {
            $errores['equipo.consultores'] = 'Una misma persona no puede ser '.mb_strtolower(etiqueta('rol.jefe')).' y '.mb_strtolower(etiqueta('rol.consultor')).' del mismo proyecto.';
        }

        // Cada persona debe tener el rol que se le asigna y estar activa.
        $ids = array_merge($jefes, $consultores->pluck('user_id')->all());
        $usuarios = User::with('roles')->whereIn('id', $ids)->get()->keyBy('id');
        foreach (['equipo.jefe_principal_id' => $jefe, 'equipo.co_jefe_id' => $coJefe] as $campo => $id) {
            if (! $id) {
                continue;
            }
            $u = $usuarios[$id] ?? null;
            if (! $u || ! $u->tieneRolSlug('jefe') || $u->estado !== 'activo') {
                $errores[$campo] = 'La persona elegida no existe, está inactiva o no tiene el perfil '.etiqueta('rol.jefe').'.';
            }
        }
        foreach ($consultores as $c) {
            $u = $usuarios[$c['user_id']] ?? null;
            if (! $u || ! $u->tieneRolSlug('consultor') || $u->estado !== 'activo') {
                $errores['equipo.consultores'] = 'Una de las personas elegidas como '.mb_strtolower(etiqueta('rol.consultor')).' no existe, está inactiva o no tiene ese perfil.';
            }
        }

        if ($errores) {
            throw ValidationException::withMessages($errores);
        }

        // Exactamente un consultor principal: si no se marco, el primero.
        if ($consultores->isNotEmpty() && $consultores->where('principal', true)->count() !== 1) {
            $consultores = $consultores->map(fn ($c, $i) => [...$c, 'principal' => $i === 0]);
        }

        return ['jefe_principal_id' => $jefe, 'co_jefe_id' => $coJefe, 'consultores' => $consultores->all()];
    }

    /**
     * Aplica el equipo: agrega, cambia de cargo o retira (borrado logico con fecha hasta).
     * $fecha = fecha efectiva de las altas y bajas (por defecto hoy).
     */
    public static function sincronizar(Proyecto $proyecto, array $equipo, ?string $fecha = null): void
    {
        $fecha ??= now()->toDateString();
        $deseados = [];
        if ($equipo['jefe_principal_id']) {
            $deseados[(int) $equipo['jefe_principal_id']] = ['jefe', 'jefe_principal'];
        }
        if ($equipo['co_jefe_id']) {
            $deseados[(int) $equipo['co_jefe_id']] = ['jefe', 'co_jefe'];
        }
        foreach ($equipo['consultores'] as $c) {
            $deseados[(int) $c['user_id']] = ['consultor', $c['principal'] ? 'consultor_principal' : 'co_consultor'];
        }

        $actuales = $proyecto->integrantes()->get()->keyBy('user_id');

        foreach ($actuales as $userId => $integrante) {
            if (! isset($deseados[$userId]) || $deseados[$userId][0] !== $integrante->tipo) {
                $integrante->forceFill(['hasta' => $fecha])->saveQuietly();
                $integrante->delete();
                $actuales->forget($userId);
            }
        }

        foreach ($deseados as $userId => [$tipo, $cargo]) {
            $integrante = $actuales[$userId] ?? null;
            if ($integrante) {
                if ($integrante->cargo !== $cargo) {
                    $integrante->update(['cargo' => $cargo]);
                }
                continue;
            }
            $nuevo = $proyecto->integrantes()->create([
                'user_id' => $userId,
                'tipo' => $tipo,
                'cargo' => $cargo,
                'desde' => $fecha,
            ]);
            if ($tipo === 'jefe') {
                $nuevo->declaracion()->create(['tiene_conflicto' => null]);
            }
            Notificador::enviar($userId, 'proyecto_asignado', 'Se le asignó el cargo de '.mb_strtolower(ProyectoIntegrante::nombreCargo($cargo)).' en '.$proyecto->codigo,
                $tipo === 'jefe' ? 'Antes de revisar entregables, declare si tiene conflicto de interés.' : $proyecto->titulo,
                '/proyectos/'.$proyecto->id, $proyecto);
        }
    }

    /** Equipo actual para el formulario. */
    public static function actual(Proyecto $proyecto): array
    {
        $integrantes = $proyecto->integrantes()->get();

        return [
            'jefe_principal_id' => $integrantes->firstWhere('cargo', 'jefe_principal')?->user_id,
            'co_jefe_id' => $integrantes->firstWhere('cargo', 'co_jefe')?->user_id,
            'consultores' => $integrantes->where('tipo', 'consultor')
                ->sortByDesc(fn ($i) => $i->cargo === 'consultor_principal')
                ->map(fn ($i) => ['user_id' => $i->user_id, 'principal' => $i->cargo === 'consultor_principal'])
                ->values()->all(),
        ];
    }

    /** Nombre del cargo para mostrar. */
    public static function cargo(ProyectoIntegrante $integrante): string
    {
        return ProyectoIntegrante::nombreCargo($integrante->cargo);
    }
}
