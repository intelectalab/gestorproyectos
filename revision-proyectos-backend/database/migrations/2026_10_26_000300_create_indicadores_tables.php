<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Indicadores del proyecto (linea base, meta, medio de verificacion) y sus
 * mediciones. La evidencia de cada medicion esta en archivos (categoria 'evidencia').
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('indicadores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->string('nombre', 200);
            $table->string('unidad', 40);
            $table->decimal('linea_base', 12, 2)->default(0);
            $table->decimal('meta', 12, 2);
            $table->date('fecha_meta')->nullable();
            $table->string('medio_verificacion', 200)->nullable();
            $table->unsignedSmallInteger('orden')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('indicador_mediciones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('indicador_id')->constrained('indicadores');
            $table->date('fecha');
            $table->decimal('valor', 12, 2);
            $table->string('comentario', 500)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['indicador_id', 'fecha']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('indicador_mediciones');
        Schema::dropIfExists('indicadores');
    }
};
