<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Entregables de cada fase (y hilos de consulta), sus responsables, los
 * mensajes del hilo de revision y el historial de cambios de estado.
 * Los adjuntos de cada mensaje estan en archivos (categoria 'adjunto').
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('entregables', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->foreignId('proyecto_fase_id')->constrained('proyecto_fases');
            $table->unsignedSmallInteger('ciclo')->default(1)->comment('Ciclo de la fase al que pertenece');
            $table->string('tipo', 20)->default('entregable')->comment('entregable | consulta');
            $table->string('titulo', 200);
            $table->foreignId('tipo_entregable_id')->nullable()->constrained('catalogo_items');
            $table->longText('instrucciones')->nullable()->comment('HTML limpio');
            $table->date('fecha_limite')->nullable();
            $table->boolean('obligatorio')->default(true);
            $table->foreignId('rubrica_id')->nullable()->constrained('rubricas')->comment('NULL = sin calificacion');
            $table->string('estado', 20)->default('pendiente')->comment('pendiente | revision | observado | completado');
            $table->decimal('nota', 5, 2)->nullable();
            $table->foreignId('fase_entregable_base_id')->nullable()->constrained('fase_entregables_base')->comment('Entregable de plantilla de origen');
            $table->timestamp('completado_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['proyecto_id', 'estado']);
            $table->index(['proyecto_fase_id', 'ciclo']);
            $table->index('fecha_limite');
        });

        Schema::create('entregable_asignados', function (Blueprint $table) {
            $table->id();
            $table->foreignId('entregable_id')->constrained('entregables');
            $table->foreignId('user_id')->constrained('users');
            $table->timestamps();

            $table->unique(['entregable_id', 'user_id']);
        });

        Schema::create('entregable_mensajes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('entregable_id')->constrained('entregables');
            $table->foreignId('user_id')->constrained('users');
            $table->foreignId('parent_id')->nullable()->constrained('entregable_mensajes')->comment('Mensaje al que responde');
            $table->longText('contenido')->comment('HTML limpio');
            $table->string('estado_resultante', 20)->nullable()->comment('Estado en que dejo el entregable');
            $table->timestamps();
        });

        Schema::create('entregable_estados', function (Blueprint $table) {
            $table->id();
            $table->foreignId('entregable_id')->constrained('entregables');
            $table->string('estado_anterior', 20)->nullable();
            $table->string('estado_nuevo', 20);
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('mensaje_id')->nullable()->constrained('entregable_mensajes')->nullOnDelete();
            $table->string('comentario', 500)->nullable();
            $table->timestamp('created_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('entregable_estados');
        Schema::dropIfExists('entregable_mensajes');
        Schema::dropIfExists('entregable_asignados');
        Schema::dropIfExists('entregables');
    }
};
