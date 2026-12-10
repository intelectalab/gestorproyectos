<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Carga el ubigeo INEI desde database/data/ubigeo_distritos.csv
 * (25 departamentos, 196 provincias, 1893 distritos). Repetible.
 */
class UbigeoSeeder extends Seeder
{
    public function run(): void
    {
        $archivo = fopen(database_path('data/ubigeo_distritos.csv'), 'r');
        fgetcsv($archivo);

        $departamentos = [];
        $provincias = [];
        $distritos = [];
        while (($fila = fgetcsv($archivo)) !== false) {
            [$ubigeo, $departamento, $provincia, $distrito] = $fila;
            $departamentos[substr($ubigeo, 0, 2)] = $departamento;
            $provincias[substr($ubigeo, 0, 4)] = $provincia;
            $distritos[] = [
                'id' => $ubigeo,
                'provincia_id' => substr($ubigeo, 0, 4),
                'departamento_id' => substr($ubigeo, 0, 2),
                'nombre' => $distrito,
            ];
        }
        fclose($archivo);

        DB::table('departamentos')->insertOrIgnore(
            collect($departamentos)->map(fn ($nombre, $id) => ['id' => (string) $id, 'nombre' => $nombre])->values()->all()
        );
        DB::table('provincias')->insertOrIgnore(
            collect($provincias)->map(fn ($nombre, $id) => [
                'id' => (string) $id, 'departamento_id' => substr((string) $id, 0, 2), 'nombre' => $nombre,
            ])->values()->all()
        );
        foreach (array_chunk($distritos, 500) as $bloque) {
            DB::table('distritos')->insertOrIgnore($bloque);
        }
    }
}
