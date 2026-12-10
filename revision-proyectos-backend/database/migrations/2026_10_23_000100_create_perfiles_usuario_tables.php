<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Datos propios de cada rol: perfil de jefe (area y temas que domina) y
 * perfil de consultor (centro de estudios, especialidad y area).
 * Son 1 a 1 con users; si la persona pierde el rol, su perfil se conserva.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('perfiles_jefe', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users');
            $table->foreignId('area_id')->nullable()->constrained('catalogo_items');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('jefe_tema', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users');
            $table->foreignId('tema_id')->constrained('catalogo_items');
            $table->timestamps();

            $table->unique(['user_id', 'tema_id']);
        });

        Schema::create('perfiles_consultor', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users');
            $table->foreignId('tipo_centro_id')->nullable()->constrained('catalogo_items');
            $table->string('centro_estudios', 200)->nullable();
            $table->string('especialidad', 150)->nullable();
            $table->foreignId('area_id')->nullable()->constrained('catalogo_items');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index('centro_estudios');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('perfiles_consultor');
        Schema::dropIfExists('jefe_tema');
        Schema::dropIfExists('perfiles_jefe');
    }
};
