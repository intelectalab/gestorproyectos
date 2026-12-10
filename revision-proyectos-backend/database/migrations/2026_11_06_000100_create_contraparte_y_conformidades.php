<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Etapa 13 (modulo opcional "contraparte"):
 *  - perfil de la contraparte: usuario de la entidad, creado con "Dar acceso" desde un contacto;
 *  - conformidades: la contraparte otorga u observa entregables y resultados marcados y el cierre del proyecto;
 *  - marca "requiere conformidad" en la plantilla, los entregables y los resultados.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('perfiles_contraparte', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users');
            $table->foreignId('entidad_id')->constrained('entidades');
            $table->foreignId('entidad_contacto_id')->nullable()->unique()->comment('contacto desde el que se dio acceso')
                ->constrained('entidad_contactos')->nullOnDelete();
            $table->string('cargo', 120)->nullable();
            $table->timestamps();
        });

        Schema::create('conformidades', function (Blueprint $table) {
            $table->id();
            $table->foreignId('proyecto_id')->constrained('proyectos');
            $table->string('conformable_type', 100)->comment('Entregable, Resultado o Proyecto (cierre)');
            $table->unsignedBigInteger('conformable_id');
            $table->string('estado', 15)->default('pendiente')->comment('pendiente | otorgada | observada');
            $table->string('mensaje', 1000)->nullable()->comment('nota de quien la solicita');
            $table->foreignId('solicitada_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('solicitada_at')->nullable();
            $table->foreignId('respondida_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('respondida_at')->nullable();
            $table->string('comentario', 2000)->nullable()->comment('obligatorio al observar');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['conformable_type', 'conformable_id']);
            $table->index(['proyecto_id', 'estado']);
        });

        Schema::table('fase_entregables_base', function (Blueprint $table) {
            $table->boolean('requiere_conformidad')->default(false)->after('obligatorio');
        });
        Schema::table('entregables', function (Blueprint $table) {
            $table->boolean('requiere_conformidad')->default(false)->after('obligatorio');
            $table->string('conformidad_estado', 15)->nullable()->after('requiere_conformidad')->comment('estado de la ultima solicitud');
        });
        Schema::table('resultados', function (Blueprint $table) {
            $table->boolean('requiere_conformidad')->default(false)->after('es_publico');
            $table->string('conformidad_estado', 15)->nullable()->after('requiere_conformidad')->comment('estado de la ultima solicitud');
        });
    }

    public function down(): void
    {
        Schema::table('resultados', fn (Blueprint $t) => $t->dropColumn(['requiere_conformidad', 'conformidad_estado']));
        Schema::table('entregables', fn (Blueprint $t) => $t->dropColumn(['requiere_conformidad', 'conformidad_estado']));
        Schema::table('fase_entregables_base', fn (Blueprint $t) => $t->dropColumn('requiere_conformidad'));
        Schema::dropIfExists('conformidades');
        Schema::dropIfExists('perfiles_contraparte');
    }
};
