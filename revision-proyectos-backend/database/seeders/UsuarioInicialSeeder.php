<?php

namespace Database\Seeders;

use App\Models\Rol;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Superadministrador inicial. La contrasena sale de SEED_ADMIN_PASSWORD (.env)
 * y el sistema obliga a cambiarla en el primer ingreso.
 */
class UsuarioInicialSeeder extends Seeder
{
    public function run(): void
    {
        $usuario = User::withTrashed()->firstOrCreate(['username' => env('SEED_ADMIN_USERNAME', 'admin')], [
            'tipo_documento' => 'DNI',
            'numero_documento' => '00000000',
            'nombres' => 'Super',
            'apellidos' => 'Administrador',
            'email' => env('SEED_ADMIN_EMAIL', 'admin@example.com'),
            'password' => env('SEED_ADMIN_PASSWORD', 'Cambiar.Inicial2026'),
            'es_superadmin' => true,
            'estado' => 'activo',
            'debe_cambiar_password' => true,
        ]);

        $usuario->roles()->syncWithoutDetaching([Rol::where('slug', 'administrador')->value('id')]);
    }
}
