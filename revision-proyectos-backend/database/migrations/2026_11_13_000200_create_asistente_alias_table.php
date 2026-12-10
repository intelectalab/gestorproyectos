<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Asistente (Etapa 16): memoria del buscador. Cuando alguien busca un termino y elige un
 * resultado cuyo nombre no lo contiene, se guarda el alias (termino normalizado -> registro)
 * con un contador de usos. Los alias son globales; cada persona solo ve los resultados
 * que ya puede ver. No usa la bitacora (no es un dato del negocio).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('asistente_alias', function (Blueprint $table) {
            $table->id();
            $table->string('termino', 120)->comment('Termino normalizado: minusculas, sin tildes ni signos');
            $table->string('aliasable_type', 20)->comment('proyecto | entidad | usuario');
            $table->unsignedBigInteger('aliasable_id');
            $table->unsignedInteger('usos')->default(1);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['termino', 'aliasable_type', 'aliasable_id']);
            $table->index(['aliasable_type', 'aliasable_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('asistente_alias');
    }
};
