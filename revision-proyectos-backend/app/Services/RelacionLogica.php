<?php

namespace App\Services;

use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Facades\DB;

/**
 * sync() con borrado logico para las tablas de relacion (rol_user, jefe_tema,
 * entregable_asignados): lo que se quita queda con deleted_at y lo que vuelve
 * a agregarse restaura la misma fila, asi la clave unica del par se mantiene.
 */
class RelacionLogica
{
    /**
     * @param  iterable<int|string>  $ids
     * @return array{agregados: int[], quitados: int[]}
     */
    public static function sincronizar(BelongsToMany $relacion, iterable $ids): array
    {
        $tabla = $relacion->getTable();
        $columnaPadre = $relacion->getForeignPivotKeyName();
        $columnaHijo = $relacion->getRelatedPivotKeyName();
        $padreId = $relacion->getParent()->getKey();

        $ids = collect($ids)->map(fn ($id) => (int) $id)->filter()->unique()->values();
        $filas = DB::table($tabla)->where($columnaPadre, $padreId)->get(['id', $columnaHijo, 'deleted_at'])
            ->keyBy(fn ($f) => (int) $f->{$columnaHijo});

        $ahora = now();
        $quitar = $filas->filter(fn ($f, $id) => $f->deleted_at === null && ! $ids->contains($id));
        $restaurar = $ids->filter(fn ($id) => isset($filas[$id]) && $filas[$id]->deleted_at !== null);
        $nuevos = $ids->reject(fn ($id) => isset($filas[$id]));

        DB::transaction(function () use ($tabla, $columnaPadre, $columnaHijo, $padreId, $filas, $quitar, $restaurar, $nuevos, $ahora) {
            if ($quitar->isNotEmpty()) {
                DB::table($tabla)->whereIn('id', $quitar->pluck('id'))
                    ->update(['deleted_at' => $ahora, 'deleted_by' => auth()->id(), 'updated_at' => $ahora]);
            }
            if ($restaurar->isNotEmpty()) {
                DB::table($tabla)->whereIn('id', $restaurar->map(fn ($id) => $filas[$id]->id)->values())
                    ->update(['deleted_at' => null, 'deleted_by' => null, 'updated_at' => $ahora]);
            }
            if ($nuevos->isNotEmpty()) {
                DB::table($tabla)->insert($nuevos->map(fn ($id) => [
                    $columnaPadre => $padreId, $columnaHijo => $id, 'created_at' => $ahora, 'updated_at' => $ahora,
                ])->values()->all());
            }
        });

        return ['agregados' => $restaurar->merge($nuevos)->values()->all(), 'quitados' => $quitar->keys()->values()->all()];
    }
}
