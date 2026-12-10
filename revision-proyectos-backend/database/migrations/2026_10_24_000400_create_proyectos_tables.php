<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Proyectos, sus fases (copiadas de la plantilla), su equipo, las
 * declaraciones de conflicto de interes y sus documentos generales.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('proyectos', function (Blueprint $table) {
            $table->id();
            $table->string('codigo', 30)->unique();
            $table->string('titulo', 300);
            $table->foreignId('entidad_id')->constrained('entidades');
            $table->foreignId('contacto_principal_id')->nullable()->constrained('entidad_contactos');
            $table->foreignId('categoria_id')->nullable()->constrained('catalogo_items');
            $table->foreignId('area_id')->nullable()->constrained('catalogo_items');
            $table->foreignId('rubrica_id')->nullable()->constrained('rubricas');
            $table->date('fecha_inicio')->nullable();
            $table->date('fecha_fin')->nullable();
            $table->string('resumen', 400)->nullable()->comment('Se muestra en el portal publico');
            $table->text('descripcion')->nullable();
            $table->text('objetivo_general')->nullable();
            $table->text('objetivos_especificos')->nullable();
            $table->string('estado', 20)->default('borrador')->comment('borrador | en_ejecucion | suspendido | culminado | archivado');
            $table->decimal('avance', 5, 2)->default(0);
            $table->string('semaforo', 10)->nullable()->comment('verde | ambar | rojo');
            $table->boolean('publicado')->default(false);
            $table->json('visibilidad_publica')->nullable()->comment('Campos visibles en el portal');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index('estado');
        });

        Schema::create('proyecto_fases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->foreignId('fase_id')->nullable()->constrained('fases');
            $table->unsignedTinyInteger('orden');
            $table->string('nombre', 100);
            $table->decimal('peso', 5, 2);
            $table->date('fecha_inicio')->nullable();
            $table->date('fecha_fin')->nullable();
            $table->string('estado', 20)->default('no_iniciada')->comment('no_iniciada | en_curso | aprobada');
            $table->unsignedSmallInteger('ciclo_actual')->default(1);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['proyecto_id', 'orden']);
        });

        Schema::create('proyecto_integrantes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->foreignId('user_id')->constrained('users');
            $table->string('tipo', 20)->comment('jefe | consultor');
            $table->string('cargo', 30)->comment('jefe_principal | co_jefe | consultor_principal | co_consultor');
            $table->date('desde')->nullable();
            $table->date('hasta')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['proyecto_id', 'tipo']);
        });

        Schema::create('declaraciones_conflicto', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_integrante_id')->unique()->constrained('proyecto_integrantes');
            $table->boolean('tiene_conflicto')->nullable()->comment('null = pendiente de declarar');
            $table->text('descripcion')->nullable();
            $table->timestamp('declarado_at')->nullable();
            $table->foreignId('atendido_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('atendido_at')->nullable();
            $table->string('resolucion', 500)->nullable();
            $table->timestamps();
        });

        Schema::create('proyecto_documentos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->foreignId('tipo_documento_id')->nullable()->constrained('catalogo_items');
            $table->string('nombre', 200);
            $table->string('descripcion', 500)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('proyecto_documentos');
        Schema::dropIfExists('declaraciones_conflicto');
        Schema::dropIfExists('proyecto_integrantes');
        Schema::dropIfExists('proyecto_fases');
        Schema::dropIfExists('proyectos');
    }
};
