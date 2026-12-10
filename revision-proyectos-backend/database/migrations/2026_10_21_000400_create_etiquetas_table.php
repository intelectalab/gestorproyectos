<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Etiquetas globales editables (nombres de roles, terminos, menus y campos).
 * El codigo usa la clave; el usuario ve singular/plural.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('etiquetas', function (Blueprint $table) {
            $table->id();
            $table->string('clave', 100)->unique();
            $table->string('grupo', 50);
            $table->string('singular', 120);
            $table->string('plural', 120)->nullable();
            $table->char('genero', 1)->default('m')->comment('m | f');
            $table->string('singular_original', 120);
            $table->string('plural_original', 120)->nullable();
            $table->char('genero_original', 1)->default('m');
            $table->string('descripcion', 255)->nullable();
            $table->unsignedSmallInteger('orden')->default(0);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index('grupo');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('etiquetas');
    }
};
