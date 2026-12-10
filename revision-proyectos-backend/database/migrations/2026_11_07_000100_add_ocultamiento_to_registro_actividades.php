<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Historial de actividad: el superadministrador puede ocultar registros a los demas
 * perfiles. No se borran: solo se marcan y se pueden volver a mostrar.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('registro_actividades', function (Blueprint $table) {
            $table->timestamp('oculto_at')->nullable()->after('created_at')->comment('Oculto a quien no es superadministrador');
            $table->foreignId('oculto_por')->nullable()->after('oculto_at')->constrained('users')->nullOnDelete();
            $table->string('oculto_motivo', 255)->nullable()->after('oculto_por');

            $table->index('oculto_at');
        });
    }

    public function down(): void
    {
        Schema::table('registro_actividades', function (Blueprint $table) {
            $table->dropForeign(['oculto_por']);
            $table->dropIndex(['oculto_at']);
            $table->dropColumn(['oculto_at', 'oculto_por', 'oculto_motivo']);
        });
    }
};
