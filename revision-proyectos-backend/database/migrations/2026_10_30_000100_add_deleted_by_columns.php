<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Quien elimino: deleted_by en tablas con borrado logico que no lo tenian
 * (criterios y niveles de rubrica, participantes y acuerdos de actas, notificaciones).
 */
return new class extends Migration
{
    private const TABLAS = ['rubrica_criterios', 'rubrica_niveles', 'acta_participantes', 'acta_acuerdos', 'notificaciones'];

    public function up(): void
    {
        foreach (self::TABLAS as $tabla) {
            Schema::table($tabla, function (Blueprint $table) {
                $table->foreignId('deleted_by')->nullable()->after('deleted_at')->constrained('users')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        foreach (self::TABLAS as $tabla) {
            Schema::table($tabla, fn (Blueprint $t) => $t->dropConstrainedForeignId('deleted_by'));
        }
    }
};
