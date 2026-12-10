<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Constancias de culminacion de proyecto (CST-AAAA-0000) con codigo de
 * verificacion publico. No se eliminan: se anulan con motivo.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('constancias', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->string('codigo', 30)->unique()->comment('CST-AAAA-0000, se verifica en el portal');
            $table->decimal('nota_final', 5, 2)->nullable()->comment('Nota final ponderada al emitir');
            $table->json('datos')->comment('Copia de lo impreso: titulo, entidad, periodo, equipo, textos');
            $table->string('estado', 20)->default('vigente')->comment('vigente | anulada');
            $table->timestamp('emitida_at')->nullable()->comment('Fecha de emision (la llena el sistema)');
            $table->foreignId('emitida_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('anulada_at')->nullable();
            $table->foreignId('anulada_por')->nullable()->constrained('users')->nullOnDelete();
            $table->string('motivo_anulacion', 500)->nullable();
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
        Schema::dropIfExists('constancias');
    }
};
