<?php

use App\Models\Configuracion as ConfiguracionModelo;
use App\Services\Configuracion;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        ConfiguracionModelo::firstOrCreate(
            ['clave' => 'institucion.desarrollado_url'],
            [
                'valor' => 'https://intelectalab.com',
                'tipo' => 'texto',
                'grupo' => 'institucion',
                'descripcion' => 'Dirección URL del desarrollador (enlace al pie de página)',
                'es_publica' => true,
            ]
        );

        // Actualiza el texto si estaba vacio
        $actual = ConfiguracionModelo::where('clave', 'institucion.desarrollado_por')->first();
        if ($actual && empty($actual->valor)) {
            $actual->update(['valor' => 'Realizado por INTELECTALAB']);
        }

        Configuracion::limpiar();
    }

    public function down(): void
    {
        ConfiguracionModelo::where('clave', 'institucion.desarrollado_url')->delete();
        Configuracion::limpiar();
    }
};
