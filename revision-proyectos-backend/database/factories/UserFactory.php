<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    public function definition(): array
    {
        return [
            'tipo_documento' => 'DNI',
            'numero_documento' => (string) fake()->unique()->numerify('########'),
            'nombres' => fake()->firstName(),
            'apellidos' => fake()->lastName().' '.fake()->lastName(),
            'email' => fake()->unique()->safeEmail(),
            'username' => Str::lower(fake()->unique()->userName()),
            'password' => 'Prueba.Segura2026',
            'estado' => 'activo',
            'debe_cambiar_password' => false,
            'remember_token' => Str::random(10),
        ];
    }
}
