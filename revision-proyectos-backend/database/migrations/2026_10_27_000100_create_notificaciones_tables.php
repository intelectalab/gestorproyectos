<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Notificaciones dentro del sistema (y su envio por correo) y las
 * preferencias de correo de cada persona por tipo de notificacion.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notificaciones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users');
            $table->string('tipo', 60)->comment('Clave del tipo (config/notificaciones.php)');
            $table->string('titulo', 200);
            $table->string('mensaje', 500)->nullable();
            $table->string('url', 300)->nullable()->comment('Ruta del frontend, por ejemplo /entregables/12');
            $table->foreignId('proyecto_id')->nullable()->constrained('proyectos')->nullOnDelete();
            $table->string('clave', 120)->nullable()->comment('Evita repetir avisos automaticos (vencimientos)');
            $table->timestamp('leida_at')->nullable();
            $table->timestamp('correo_enviado_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['user_id', 'leida_at']);
            $table->unique(['user_id', 'clave']);
        });

        Schema::create('notificacion_preferencias', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users');
            $table->string('tipo', 60);
            $table->boolean('por_correo')->default(true);
            $table->timestamps();

            $table->unique(['user_id', 'tipo']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notificacion_preferencias');
        Schema::dropIfExists('notificaciones');
    }
};
