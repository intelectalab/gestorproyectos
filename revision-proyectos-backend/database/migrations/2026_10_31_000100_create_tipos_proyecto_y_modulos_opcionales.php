<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Modulos opcionales (contraparte, etica, trl, visitas, ctivitae) y tipos de proyecto,
 * cada uno con su plantilla de fases. Campos nuevos del proyecto (linea de investigacion,
 * etica, TRL, avance planificado) y fechas reales de cada fase.
 * Lo existente pasa al tipo "Investigacion-accion".
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('modulos_opcionales', function (Blueprint $table) {
            $table->id();
            $table->string('clave', 30)->unique()->comment('contraparte | etica | trl | visitas | ctivitae');
            $table->string('nombre', 100);
            $table->string('descripcion', 255)->nullable();
            $table->boolean('activo')->default(false);
            $table->unsignedSmallInteger('orden')->default(0);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('tipos_proyecto', function (Blueprint $table) {
            $table->id();
            $table->string('nombre', 120)->unique();
            $table->string('descripcion', 255)->nullable();
            $table->boolean('activo')->default(true);
            $table->unsignedSmallInteger('orden')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        // Tipo al que pasa todo lo existente.
        $tipoId = DB::table('tipos_proyecto')->insertGetId([
            'nombre' => 'Investigación-acción',
            'descripcion' => 'Diagnóstico, plan de acción, implementación y evaluación con la entidad',
            'activo' => true,
            'orden' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Plantilla de fases por tipo: el orden es unico dentro de cada tipo.
        Schema::table('fases', function (Blueprint $table) {
            $table->foreignId('tipo_proyecto_id')->nullable()->after('id')->constrained('tipos_proyecto');
        });
        DB::table('fases')->update(['tipo_proyecto_id' => $tipoId]);
        Schema::table('fases', function (Blueprint $table) {
            $table->unsignedBigInteger('tipo_proyecto_id')->nullable(false)->change();
            $table->dropUnique('fases_orden_unique');
            $table->unique(['tipo_proyecto_id', 'orden']);
        });

        Schema::table('fase_entregables_base', function (Blueprint $table) {
            $table->boolean('solo_si_etica')->default(false)->after('obligatorio')
                ->comment('Se agrega solo si el proyecto involucra personas y el modulo etica esta activo');
        });

        Schema::table('proyectos', function (Blueprint $table) {
            $table->foreignId('tipo_proyecto_id')->nullable()->after('entidad_id')->constrained('tipos_proyecto');
            $table->string('linea_investigacion', 200)->nullable()->after('area_id');
            $table->boolean('involucra_personas')->default(false)->after('objetivos_especificos')->comment('Modulo etica');
            $table->unsignedTinyInteger('trl_inicial')->nullable()->after('involucra_personas')->comment('Modulo trl (1 a 9)');
            $table->unsignedTinyInteger('trl_meta')->nullable()->after('trl_inicial');
            $table->unsignedTinyInteger('trl_actual')->nullable()->after('trl_meta');
            $table->decimal('avance_planificado', 5, 2)->default(0)->after('avance')->comment('Segun las fechas de las fases (calculado)');
        });
        DB::table('proyectos')->update(['tipo_proyecto_id' => $tipoId]);
        Schema::table('proyectos', function (Blueprint $table) {
            $table->unsignedBigInteger('tipo_proyecto_id')->nullable(false)->change();
        });

        Schema::table('proyecto_fases', function (Blueprint $table) {
            $table->date('fecha_inicio_real')->nullable()->after('fecha_fin');
            $table->date('fecha_fin_real')->nullable()->after('fecha_inicio_real');
            $table->string('estado', 20)->default('no_iniciada')
                ->comment('no_iniciada | en_curso | en_revision | aprobada | reabierta')->change();
        });
    }

    public function down(): void
    {
        Schema::table('proyecto_fases', function (Blueprint $table) {
            $table->dropColumn(['fecha_inicio_real', 'fecha_fin_real']);
            $table->string('estado', 20)->default('no_iniciada')->comment('no_iniciada | en_curso | aprobada')->change();
        });
        Schema::table('proyectos', function (Blueprint $table) {
            $table->dropConstrainedForeignId('tipo_proyecto_id');
            $table->dropColumn(['linea_investigacion', 'involucra_personas', 'trl_inicial', 'trl_meta', 'trl_actual', 'avance_planificado']);
        });
        Schema::table('fase_entregables_base', fn (Blueprint $t) => $t->dropColumn('solo_si_etica'));
        Schema::table('fases', function (Blueprint $table) {
            $table->dropUnique(['tipo_proyecto_id', 'orden']);
            $table->dropConstrainedForeignId('tipo_proyecto_id');
            $table->unique('orden');
        });
        Schema::dropIfExists('tipos_proyecto');
        Schema::dropIfExists('modulos_opcionales');
    }
};
