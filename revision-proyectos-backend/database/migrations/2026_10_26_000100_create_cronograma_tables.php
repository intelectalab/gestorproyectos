<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cronograma del proyecto: actividades e hitos por fase, linea base y
 * solicitudes de reprogramacion.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('proyectos', function (Blueprint $table) {
            $table->timestamp('linea_base_at')->nullable()->after('semaforo')->comment('Cuando se fijo la linea base del cronograma');
            $table->foreignId('linea_base_por')->nullable()->after('linea_base_at')->constrained('users')->nullOnDelete();
        });

        Schema::create('cronograma_actividades', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->foreignId('proyecto_fase_id')->constrained('proyecto_fases');
            $table->string('nombre', 200);
            $table->string('descripcion', 1000)->nullable();
            $table->boolean('es_hito')->default(false)->comment('Hito: una fecha, sin duracion');
            $table->date('fecha_inicio');
            $table->date('fecha_fin');
            $table->date('base_inicio')->nullable()->comment('Linea base: fecha de inicio al fijarla');
            $table->date('base_fin')->nullable()->comment('Linea base: fecha de fin al fijarla');
            $table->foreignId('responsable_id')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedTinyInteger('avance')->default(0)->comment('0 a 100');
            $table->unsignedSmallInteger('orden')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['proyecto_id', 'fecha_inicio']);
        });

        Schema::create('cronograma_reprogramaciones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('actividad_id')->constrained('cronograma_actividades');
            $table->foreignId('solicitado_por')->constrained('users');
            $table->date('inicio_anterior');
            $table->date('fin_anterior');
            $table->date('inicio_nuevo');
            $table->date('fin_nuevo');
            $table->string('motivo', 1000);
            $table->string('estado', 20)->default('pendiente')->comment('pendiente | aprobada | rechazada');
            $table->foreignId('resuelto_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('resuelto_at')->nullable();
            $table->string('respuesta', 500)->nullable();
            $table->timestamps();

            $table->index(['actividad_id', 'estado']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cronograma_reprogramaciones');
        Schema::dropIfExists('cronograma_actividades');
        Schema::table('proyectos', function (Blueprint $table) {
            $table->dropConstrainedForeignId('linea_base_por');
            $table->dropColumn('linea_base_at');
        });
    }
};
