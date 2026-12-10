<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Ubigeo INEI del Peru. La llave es el codigo oficial (2, 4 y 6 digitos).
 * Datos de referencia: no se editan desde la interfaz.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('departamentos', function (Blueprint $table) {
            $table->char('id', 2)->primary();
            $table->string('nombre', 60);
        });

        Schema::create('provincias', function (Blueprint $table) {
            $table->char('id', 4)->primary();
            $table->char('departamento_id', 2);
            $table->string('nombre', 60);

            $table->foreign('departamento_id')->references('id')->on('departamentos');
        });

        Schema::create('distritos', function (Blueprint $table) {
            $table->char('id', 6)->primary();
            $table->char('provincia_id', 4);
            $table->char('departamento_id', 2);
            $table->string('nombre', 80);

            $table->foreign('provincia_id')->references('id')->on('provincias');
            $table->foreign('departamento_id')->references('id')->on('departamentos');
            $table->index('nombre');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('distritos');
        Schema::dropIfExists('provincias');
        Schema::dropIfExists('departamentos');
    }
};
