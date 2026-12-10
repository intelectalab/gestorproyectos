<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Etapa 12:
 *  - informe de hito por fase y ciclo, con el cumplimiento de sus indicadores (compuerta de aprobacion);
 *  - resultados del proyecto (productos), con evidencias y visibilidad publica;
 *  - constancias por integrante (constancias.user_id).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('indicadores', function (Blueprint $table) {
            $table->foreignId('proyecto_fase_id')->nullable()->after('proyecto_id')->constrained('proyecto_fases');
        });

        Schema::create('informes_hito', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_fase_id')->constrained('proyecto_fases');
            $table->unsignedSmallInteger('ciclo');
            $table->string('estado', 15)->default('borrador')->comment('borrador | presentado | observado | aprobado');
            $table->mediumText('analisis')->nullable()->comment('HTML del editor');
            $table->decimal('cumplimiento', 5, 2)->nullable()->comment('promedio del cumplimiento de sus indicadores');
            $table->unsignedTinyInteger('trl_alcanzado')->nullable();
            $table->foreignId('presentado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('presentado_at')->nullable();
            $table->foreignId('revisado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('revisado_at')->nullable();
            $table->text('comentario_revision')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['proyecto_fase_id', 'ciclo']);
        });

        // Copia de cada indicador al presentar el informe (meta y valor logrado de ese momento).
        Schema::create('informe_hito_indicadores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('informe_hito_id')->constrained('informes_hito');
            $table->foreignId('indicador_id')->constrained('indicadores');
            $table->decimal('linea_base', 12, 2)->default(0);
            $table->decimal('meta', 12, 2);
            $table->decimal('logrado', 12, 2)->nullable()->comment('ultimo valor medido al presentar');
            $table->decimal('cumplimiento', 5, 2)->nullable();
            $table->string('comentario', 255)->nullable();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('resultados', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->foreignId('proyecto_fase_id')->nullable()->constrained('proyecto_fases');
            $table->foreignId('tipo_resultado_id')->constrained('catalogo_items');
            $table->string('titulo', 200);
            $table->string('descripcion', 1000)->nullable();
            $table->date('fecha');
            $table->string('enlace', 255)->nullable();
            $table->boolean('es_publico')->default(false)->comment('se muestra en el portal si el proyecto lo permite');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::table('constancias', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable()->after('proyecto_id')
                ->comment('null = constancia del proyecto; con valor = de un integrante')->constrained('users');
        });
    }

    public function down(): void
    {
        Schema::table('constancias', function (Blueprint $table) {
            $table->dropConstrainedForeignId('user_id');
        });
        Schema::dropIfExists('resultados');
        Schema::dropIfExists('informe_hito_indicadores');
        Schema::dropIfExists('informes_hito');
        Schema::table('indicadores', function (Blueprint $table) {
            $table->dropConstrainedForeignId('proyecto_fase_id');
        });
    }
};
