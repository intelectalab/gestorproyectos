<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Rubricas de calificacion: criterios con peso (suman 100) y niveles de logro
 * que cubren la escala (por ejemplo 0 a 20).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rubricas', function (Blueprint $table) {
            $table->id();
            $table->string('nombre', 120);
            $table->string('descripcion', 255)->nullable();
            $table->decimal('escala_min', 5, 2)->default(0);
            $table->decimal('escala_max', 5, 2)->default(20);
            $table->boolean('es_predeterminada')->default(false);
            $table->boolean('activo')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('rubrica_criterios', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rubrica_id')->constrained('rubricas');
            $table->string('nombre', 120);
            $table->string('descripcion', 255)->nullable();
            $table->decimal('peso', 5, 2);
            $table->unsignedSmallInteger('orden')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('rubrica_niveles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rubrica_id')->constrained('rubricas');
            $table->string('nombre', 60);
            $table->decimal('nota_min', 5, 2);
            $table->decimal('nota_max', 5, 2);
            $table->unsignedSmallInteger('orden')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rubrica_niveles');
        Schema::dropIfExists('rubrica_criterios');
        Schema::dropIfExists('rubricas');
    }
};
