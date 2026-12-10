<?php

namespace App\Services;

use App\Models\CambioEquipo;
use App\Models\Proyecto;
use App\Models\ProyectoIntegrante;
use Illuminate\Validation\ValidationException;

/**
 * Cambios de equipo (F9): calcula como queda el equipo despues de un alta, baja,
 * reemplazo o cambio de cargo, y registra los cambios que hace el administrador
 * directamente (quedan como ya aprobados).
 *
 * El equipo se maneja con la misma forma que EquipoProyecto:
 * ['jefe_principal_id' => ?, 'co_jefe_id' => ?, 'consultores' => [['user_id' => .., 'principal' => bool]]]
 */
class CambiosEquipo
{
    /**
     * Equipo resultante. Lanza ValidationException si el cambio no es posible.
     * @param  array{tipo: string, user_id: int, reemplaza_user_id?: ?int, cargo?: ?string}  $cambio
     */
    public static function resultado(Proyecto $proyecto, array $cambio): array
    {
        $equipo = EquipoProyecto::actual($proyecto);
        $persona = (int) $cambio['user_id'];
        $cargoActual = self::cargoDe($equipo, $persona);
        $cargo = $cambio['cargo'] ?? null;
        $jefe = mb_strtolower(etiqueta('cargo.jefe_principal'));

        switch ($cambio['tipo']) {
            case 'alta':
                if ($cargoActual) {
                    self::error('user_id', 'Esa persona ya forma parte del equipo. Si quiere cambiar su cargo, pida un cambio de cargo.');
                }
                if ($cargo === 'jefe_principal' && $equipo['jefe_principal_id']) {
                    self::error('cargo', "El proyecto ya tiene {$jefe}: pida un reemplazo.");
                }
                if ($cargo === 'co_jefe' && $equipo['co_jefe_id']) {
                    self::error('cargo', 'El proyecto ya tiene '.mb_strtolower(etiqueta('cargo.co_jefe')).': pida un reemplazo.');
                }
                $equipo = self::poner($equipo, $persona, $cargo);
                break;

            case 'baja':
                if (! $cargoActual) {
                    self::error('user_id', 'Esa persona no forma parte del equipo.');
                }
                if ($cargoActual === 'jefe_principal') {
                    self::error('user_id', "El {$jefe} no se puede dar de baja sin alguien que lo reemplace: pida un reemplazo.");
                }
                $equipo = self::quitar($equipo, $persona);
                break;

            case 'reemplazo':
                $sale = (int) ($cambio['reemplaza_user_id'] ?? 0);
                $cargoSale = self::cargoDe($equipo, $sale);
                if (! $cargoSale) {
                    self::error('reemplaza_user_id', 'La persona a reemplazar no forma parte del equipo.');
                }
                if ($cargoActual) {
                    self::error('user_id', 'La persona que entra ya forma parte del equipo.');
                }
                $equipo = self::poner(self::quitar($equipo, $sale), $persona, $cargoSale);
                break;

            case 'cambio_cargo':
                if (! $cargoActual) {
                    self::error('user_id', 'Esa persona no forma parte del equipo.');
                }
                if ($cargoActual === $cargo) {
                    self::error('cargo', 'Esa persona ya tiene ese cargo.');
                }
                if (ProyectoIntegrante::CARGOS[$cargoActual][0] !== ProyectoIntegrante::CARGOS[$cargo][0]) {
                    self::error('cargo', 'El cambio de cargo es dentro del mismo perfil. Para pasar de '.mb_strtolower(etiqueta('rol.jefe'))
                        .' a '.mb_strtolower(etiqueta('rol.consultor')).' (o al reves), pida una baja y luego un alta.');
                }
                if ($cargoActual === 'consultor_principal' && count($equipo['consultores']) === 1) {
                    self::error('cargo', 'Es el único '.mb_strtolower(etiqueta('rol.consultor')).' del proyecto: debe seguir como principal.');
                }
                if ($cargoActual === 'jefe_principal') {
                    self::error('cargo', "El {$jefe} deja ese cargo cuando otra persona lo asume: pida el cambio de cargo de quien será el nuevo {$jefe}.");
                }
                $equipo = self::poner(self::quitar($equipo, $persona), $persona, $cargo, $equipo);
                break;
        }

        return $equipo;
    }

    /**
     * Registra como aprobados los cambios que el administrador hizo directamente
     * (decision D3): una fila por alta, baja o cambio de cargo.
     */
    public static function registrarDirectos(Proyecto $proyecto, array $antes, array $despues, string $motivo): void
    {
        $previo = self::cargos($antes);
        $nuevo = self::cargos($despues);
        $filas = [];
        foreach ($previo as $userId => $cargo) {
            if (! isset($nuevo[$userId])) {
                $filas[] = ['tipo' => 'baja', 'user_id' => $userId, 'cargo' => null];
            } elseif ($nuevo[$userId] !== $cargo) {
                $filas[] = ['tipo' => 'cambio_cargo', 'user_id' => $userId, 'cargo' => $nuevo[$userId]];
            }
        }
        foreach ($nuevo as $userId => $cargo) {
            if (! isset($previo[$userId])) {
                $filas[] = ['tipo' => 'alta', 'user_id' => $userId, 'cargo' => $cargo];
            }
        }

        foreach ($filas as $fila) {
            CambioEquipo::create([
                ...$fila,
                'proyecto_id' => $proyecto->id,
                'fecha_efectiva' => now()->toDateString(),
                'motivo' => $motivo,
                'estado' => 'aprobado',
                'resuelto_por' => auth()->id(),
                'resuelto_at' => now(),
                'created_by' => auth()->id(),
            ]);
        }
    }

    /** user_id => cargo del equipo dado. */
    public static function cargos(array $equipo): array
    {
        $cargos = [];
        if (! empty($equipo['jefe_principal_id'])) {
            $cargos[(int) $equipo['jefe_principal_id']] = 'jefe_principal';
        }
        if (! empty($equipo['co_jefe_id'])) {
            $cargos[(int) $equipo['co_jefe_id']] = 'co_jefe';
        }
        foreach ($equipo['consultores'] ?? [] as $c) {
            $cargos[(int) $c['user_id']] = $c['principal'] ? 'consultor_principal' : 'co_consultor';
        }

        return $cargos;
    }

    private static function cargoDe(array $equipo, int $userId): ?string
    {
        return self::cargos($equipo)[$userId] ?? null;
    }

    private static function quitar(array $equipo, int $userId): array
    {
        if ((int) $equipo['jefe_principal_id'] === $userId) {
            $equipo['jefe_principal_id'] = null;
        }
        if ((int) $equipo['co_jefe_id'] === $userId) {
            $equipo['co_jefe_id'] = null;
        }
        $equipo['consultores'] = collect($equipo['consultores'])->reject(fn ($c) => (int) $c['user_id'] === $userId)->values()->all();

        return $equipo;
    }

    /**
     * Pone a la persona en el cargo. Si el cargo es unico y lo ocupa otra persona
     * (cambio de cargo hacia principal), esa persona pasa al cargo que dejo la primera.
     */
    private static function poner(array $equipo, int $userId, string $cargo, ?array $original = null): array
    {
        $cargoAnterior = $original ? self::cargoDe($original, $userId) : null;

        if ($cargo === 'jefe_principal' || $cargo === 'co_jefe') {
            $campo = $cargo === 'jefe_principal' ? 'jefe_principal_id' : 'co_jefe_id';
            $otroCampo = $cargo === 'jefe_principal' ? 'co_jefe_id' : 'jefe_principal_id';
            if ($equipo[$campo] && $cargoAnterior) {
                $equipo[$otroCampo] = $equipo[$campo];
            }
            $equipo[$campo] = $userId;

            return $equipo;
        }

        $principal = $cargo === 'consultor_principal';
        $consultores = collect($equipo['consultores'])
            ->map(fn ($c) => $principal ? [...$c, 'principal' => false] : $c);
        $equipo['consultores'] = $consultores->push(['user_id' => $userId, 'principal' => $principal])->values()->all();

        return $equipo;
    }

    private static function error(string $campo, string $mensaje): never
    {
        throw ValidationException::withMessages([$campo => $mensaje]);
    }
}
