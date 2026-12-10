<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Borrado logico en las tablas de datos que aun no lo tenian y en las tablas de
 * relacion (roles de un usuario, temas de un jefe, asignados de un entregable).
 * En las de relacion, quitar marca deleted_at y volver a agregar restaura la misma fila.
 */
return new class extends Migration
{
    private const TABLAS = [
        'fases', 'proyecto_fases', 'calificaciones', 'calificacion_detalles', 'declaraciones_conflicto',
        'cronograma_reprogramaciones', 'entregable_mensajes', 'rol_user', 'jefe_tema', 'entregable_asignados',
    ];

    public function up(): void
    {
        foreach (self::TABLAS as $tabla) {
            Schema::table($tabla, function (Blueprint $table) {
                $table->softDeletes();
                $table->foreignId('deleted_by')->nullable()->after('deleted_at')->constrained('users')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        foreach (self::TABLAS as $tabla) {
            Schema::table($tabla, function (Blueprint $table) {
                $table->dropConstrainedForeignId('deleted_by');
                $table->dropSoftDeletes();
            });
        }
    }
};
