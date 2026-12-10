<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Plantilla unica de fases (las 5 de investigacion-accion) y los entregables
 * obligatorios de cada fase. Al crear un proyecto se copian a proyecto_fases:
 * cambiar la plantilla no afecta a los proyectos ya creados.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('fases', function (Blueprint $table) {
            $table->id();
            $table->unsignedTinyInteger('orden')->unique();
            $table->string('nombre', 100);
            $table->string('descripcion', 255)->nullable();
            $table->decimal('peso', 5, 2)->comment('Porcentaje del avance total; las 5 suman 100');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('fase_entregables_base', function (Blueprint $table) {
            $table->id();
            $table->foreignId('fase_id')->constrained('fases');
            $table->string('nombre', 150);
            $table->foreignId('tipo_entregable_id')->nullable()->constrained('catalogo_items');
            $table->boolean('obligatorio')->default(true);
            $table->unsignedSmallInteger('orden')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('fase_entregables_base');
        Schema::dropIfExists('fases');
    }
};
