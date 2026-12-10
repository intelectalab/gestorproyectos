<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Configuracion general clave-valor (institucion, apariencia, seguridad, correo).
 * es_publica = se envia al login y al portal sin iniciar sesion.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('configuraciones', function (Blueprint $table) {
            $table->id();
            $table->string('clave', 100)->unique();
            $table->text('valor')->nullable();
            $table->string('tipo', 20)->default('texto')->comment('texto | numero | booleano | color | json | secreto');
            $table->string('grupo', 50);
            $table->string('descripcion', 255)->nullable();
            $table->boolean('es_publica')->default(false);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index('grupo');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('configuraciones');
    }
};
