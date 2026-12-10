<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Ciclos de cada fase (aprobacion y reapertura) y calificaciones con rubrica.
 * Una calificacion pertenece a un entregable o a un ciclo de fase (polimorfica).
 * El detalle guarda una copia del criterio y su peso: si la rubrica cambia
 * despues, las notas ya registradas no se alteran.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('fase_ciclos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_fase_id')->constrained('proyecto_fases');
            $table->unsignedSmallInteger('ciclo');
            $table->decimal('nota', 5, 2)->nullable();
            $table->text('comentario')->nullable();
            $table->foreignId('aprobado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('aprobado_at')->nullable();
            $table->foreignId('reabierto_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reabierto_at')->nullable();
            $table->string('motivo_reapertura', 1000)->nullable();
            $table->timestamps();

            $table->unique(['proyecto_fase_id', 'ciclo']);
        });

        Schema::create('calificaciones', function (Blueprint $table) {
            $table->id();
            $table->string('calificable_type', 150);
            $table->unsignedBigInteger('calificable_id');
            $table->foreignId('rubrica_id')->nullable()->constrained('rubricas');
            $table->foreignId('evaluador_id')->nullable()->constrained('users')->nullOnDelete();
            $table->decimal('nota_final', 5, 2);
            $table->string('nivel', 60)->nullable();
            $table->text('comentario')->nullable();
            $table->timestamps();

            $table->index(['calificable_type', 'calificable_id']);
        });

        Schema::create('calificacion_detalles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('calificacion_id')->constrained('calificaciones');
            $table->foreignId('rubrica_criterio_id')->nullable()->constrained('rubrica_criterios');
            $table->string('criterio', 120)->comment('Copia del nombre del criterio');
            $table->decimal('peso', 5, 2)->comment('Copia del peso del criterio');
            $table->decimal('nota', 5, 2);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('calificacion_detalles');
        Schema::dropIfExists('calificaciones');
        Schema::dropIfExists('fase_ciclos');
    }
};
