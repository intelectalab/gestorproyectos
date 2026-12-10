<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Etapa 14:
 *  - Visitas de campo (modulo opcional "visitas"): un acta de tipo "visita", con su propia numeracion VIS-001.
 *  - Lectura de los mensajes de los hilos de revision (quien leyo cada mensaje).
 *  - Aceptacion de la politica de privacidad (Ley 29733) y enlaces CTI Vitae / ORCID.
 *  - Bloqueo automatico de IP por intentos fallidos.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('actas', function (Blueprint $table) {
            $table->string('tipo', 10)->default('reunion')->after('proyecto_id')->comment('reunion | visita');
            $table->string('tipo_visita', 15)->nullable()->after('tipo')->comment('programada | sin_aviso (solo visitas)');
        });
        // Reuniones y visitas numeran por separado. El indice nuevo empieza por proyecto_id,
        // asi la llave foranea sigue teniendo indice al quitar el anterior.
        Schema::table('actas', function (Blueprint $table) {
            $table->unique(['proyecto_id', 'tipo', 'numero']);
        });
        Schema::table('actas', function (Blueprint $table) {
            $table->dropUnique(['proyecto_id', 'numero']);
        });

        Schema::create('entregable_mensaje_lecturas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('mensaje_id')->constrained('entregable_mensajes');
            $table->foreignId('user_id')->constrained('users');
            $table->timestamp('leido_at')->nullable();
            $table->timestamps();

            $table->unique(['mensaje_id', 'user_id']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->timestamp('politica_aceptada_at')->nullable()->after('password_cambiado_at')->comment('Ley 29733');
            $table->string('politica_version', 20)->nullable()->after('politica_aceptada_at');
        });

        foreach (['perfiles_jefe' => 'area_id', 'perfiles_consultor' => 'area_id'] as $tabla => $despues) {
            Schema::table($tabla, function (Blueprint $table) use ($despues) {
                $table->string('cti_vitae_url', 255)->nullable()->after($despues);
                $table->char('orcid', 19)->nullable()->after('cti_vitae_url')->comment('0000-0000-0000-000X');
            });
        }

        Schema::table('ip_bloqueadas', function (Blueprint $table) {
            $table->boolean('automatico')->default(false)->after('hasta')->comment('Bloqueo por intentos fallidos');
        });
    }

    public function down(): void
    {
        Schema::table('ip_bloqueadas', fn (Blueprint $table) => $table->dropColumn('automatico'));
        foreach (['perfiles_jefe', 'perfiles_consultor'] as $tabla) {
            Schema::table($tabla, fn (Blueprint $table) => $table->dropColumn(['cti_vitae_url', 'orcid']));
        }
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['politica_aceptada_at', 'politica_version']));
        Schema::dropIfExists('entregable_mensaje_lecturas');

        Schema::table('actas', function (Blueprint $table) {
            $table->unique(['proyecto_id', 'numero']);
        });
        Schema::table('actas', function (Blueprint $table) {
            $table->dropUnique(['proyecto_id', 'tipo', 'numero']);
            $table->dropColumn(['tipo', 'tipo_visita']);
        });
    }
};
