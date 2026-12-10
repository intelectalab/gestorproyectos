<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Etapa 11:
 *  - documentos obligatorios para pasar a "En ejecucion" y nivel de acceso de cada documento;
 *  - huella sha256 de cada archivo y registro de sus descargas;
 *  - solicitudes de cambio de equipo con aprobacion del administrador.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('proyecto_documentos', function (Blueprint $table) {
            $table->string('obligatorio_tipo', 30)->nullable()->after('tipo_documento_id')
                ->comment('confidencialidad | propiedad_intelectual | etica (null = documento general)');
            $table->string('nivel', 15)->default('interno')->after('obligatorio_tipo')->comment('publico | interno | confidencial');
        });

        Schema::table('archivos', function (Blueprint $table) {
            $table->char('sha256', 64)->nullable()->after('tamano')->comment('huella del contenido; se calcula al subir');
        });

        // Historial que solo se agrega: sin borrado logico (como registro_actividades).
        Schema::create('archivo_descargas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('archivo_id')->constrained('archivos');
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('ip', 45)->nullable();
            $table->string('agente', 255)->nullable()->comment('navegador (user agent)');
            $table->timestamp('created_at')->nullable();

            $table->index(['archivo_id', 'created_at']);
        });

        Schema::create('cambios_equipo', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->string('tipo', 20)->comment('alta | baja | reemplazo | cambio_cargo');
            $table->foreignId('user_id')->constrained('users')->comment('persona que entra, sale o cambia de cargo');
            $table->foreignId('reemplaza_user_id')->nullable()->constrained('users')->comment('persona que sale (solo reemplazo)');
            $table->string('cargo', 30)->nullable()->comment('cargo que tendra (alta, reemplazo y cambio de cargo)');
            $table->date('fecha_efectiva');
            $table->text('motivo');
            $table->string('estado', 15)->default('pendiente')->comment('pendiente | aprobado | rechazado | anulado');
            $table->foreignId('resuelto_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('resuelto_at')->nullable();
            $table->string('comentario', 500)->nullable()->comment('respuesta de quien resuelve');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['proyecto_id', 'estado']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cambios_equipo');
        Schema::dropIfExists('archivo_descargas');
        Schema::table('archivos', function (Blueprint $table) {
            $table->dropColumn('sha256');
        });
        Schema::table('proyecto_documentos', function (Blueprint $table) {
            $table->dropColumn(['obligatorio_tipo', 'nivel']);
        });
    }
};
