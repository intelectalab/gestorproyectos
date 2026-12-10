<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

/**
 * Datos iniciales. Cada seeder es repetible: no duplica ni pisa lo que el usuario ya edito.
 * Los mismos datos estan en docs/DOCUMENTACION_CAMBIOS_BD_COMPLETA.sql.
 */
class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $this->call([
            EtiquetaSeeder::class,
            ConfiguracionSeeder::class,
            ModuloOpcionalSeeder::class,
            RolSeeder::class,
            ModuloSeeder::class,
            UsuarioInicialSeeder::class,
            CatalogoSeeder::class,
            UbigeoSeeder::class,
            FaseRubricaSeeder::class,
        ]);
    }
}
