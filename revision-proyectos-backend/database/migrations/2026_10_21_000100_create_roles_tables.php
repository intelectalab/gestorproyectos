<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Roles y su asignacion a usuarios (un usuario puede tener varios roles).
 * Los roles del sistema toman su nombre visible de la tabla etiquetas (etiqueta_clave).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 50)->unique();
            $table->string('nombre', 80);
            $table->string('etiqueta_clave', 100)->nullable()->comment('Si tiene valor, el nombre visible sale de etiquetas');
            $table->string('descripcion', 255)->nullable();
            $table->string('icono', 50)->nullable()->comment('Nombre de icono lucide-react');
            $table->boolean('es_sistema')->default(false);
            $table->boolean('visible_login')->default(true);
            $table->unsignedSmallInteger('orden')->default(0);
            $table->boolean('activo')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('rol_user', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rol_id')->constrained('roles');
            $table->foreignId('user_id')->constrained('users');
            $table->timestamps();

            $table->unique(['rol_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rol_user');
        Schema::dropIfExists('roles');
    }
};
