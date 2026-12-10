<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Actas de reunion de monitoreo: participantes (con la lectura que marca el
 * jefe a mano) y acuerdos (que pueden convertirse en actividad del cronograma).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('actas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->unsignedInteger('numero')->comment('Correlativo dentro del proyecto');
            $table->string('codigo', 30)->comment('ACT-001');
            $table->date('fecha');
            $table->time('hora_inicio')->nullable();
            $table->time('hora_fin')->nullable();
            $table->string('modalidad', 20)->comment('presencial | virtual | mixta');
            $table->string('lugar', 200)->nullable()->comment('Lugar o enlace de la reunion');
            $table->longText('agenda')->nullable()->comment('HTML limpio');
            $table->longText('desarrollo')->nullable()->comment('HTML limpio');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['proyecto_id', 'numero']);
            $table->index('fecha');
        });

        Schema::create('acta_participantes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('acta_id')->constrained('actas');
            $table->foreignId('user_id')->nullable()->constrained('users')->comment('Integrante del sistema');
            $table->foreignId('entidad_contacto_id')->nullable()->constrained('entidad_contactos')->comment('Contacto de la entidad');
            $table->string('nombre', 200)->comment('Copia del nombre o persona externa');
            $table->string('cargo', 150)->nullable();
            $table->timestamp('lectura_at')->nullable()->comment('Lectura confirmada (la marca el jefe)');
            $table->foreignId('lectura_marcada_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('acta_acuerdos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('acta_id')->constrained('actas');
            $table->string('descripcion', 500);
            $table->foreignId('responsable_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('responsable_nombre', 200)->nullable()->comment('Copia del nombre o persona externa');
            $table->date('fecha_compromiso')->nullable();
            $table->boolean('cumplido')->default(false);
            $table->foreignId('actividad_id')->nullable()->constrained('cronograma_actividades')->nullOnDelete()->comment('Actividad creada desde el acuerdo');
            $table->unsignedSmallInteger('orden')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('acta_acuerdos');
        Schema::dropIfExists('acta_participantes');
        Schema::dropIfExists('actas');
    }
};
