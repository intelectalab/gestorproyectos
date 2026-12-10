<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Historial de actividad (bitacora). Solo insercion: no se edita ni se borra,
 * por eso no tiene updated_at ni deleted_at.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('registro_actividades', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('rol_id')->nullable()->constrained('roles')->nullOnDelete();
            $table->string('ip', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->string('modulo', 60);
            $table->string('accion', 30)->comment('crear | editar | eliminar | restaurar | login | logout | ...');
            $table->string('auditable_type', 150)->nullable();
            $table->unsignedBigInteger('auditable_id')->nullable();
            $table->string('descripcion', 500);
            $table->json('valores_anteriores')->nullable();
            $table->json('valores_nuevos')->nullable();
            $table->timestamp('created_at')->nullable();

            $table->index(['auditable_type', 'auditable_id'], 'registro_actividades_auditable_index');
            $table->index('modulo');
            $table->index('accion');
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('registro_actividades');
    }
};
