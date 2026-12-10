<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Archivos subidos (CV, y en etapas siguientes documentos, evidencias, actas...).
 * Polimorfica: archivable_type/archivable_id indican a quien pertenece.
 * Cada archivo nuevo de la misma categoria sube la version; las anteriores
 * se conservan. Los archivos fisicos viven en storage/app/private.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('archivos', function (Blueprint $table) {
            $table->id();
            $table->string('archivable_type', 150);
            $table->unsignedBigInteger('archivable_id');
            $table->string('categoria', 40)->comment('cv, documento, evidencia, ...');
            $table->string('nombre_original', 255);
            $table->string('ruta', 255);
            $table->string('extension', 10);
            $table->string('mime', 100)->nullable();
            $table->unsignedInteger('tamano')->comment('bytes');
            $table->unsignedSmallInteger('version')->default(1);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['archivable_type', 'archivable_id', 'categoria'], 'archivos_archivable_categoria_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('archivos');
    }
};
