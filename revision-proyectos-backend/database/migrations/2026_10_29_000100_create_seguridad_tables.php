<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Seguridad: doble factor (2FA) por usuario, historial de contrasenas,
 * IP bloqueadas y sesiones de soporte ("ingresar como").
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->text('dos_factor_secreto')->nullable()->after('tema')->comment('Clave TOTP cifrada');
            $table->text('dos_factor_codigos')->nullable()->after('dos_factor_secreto')->comment('Codigos de recuperacion (hash), cifrados');
            $table->timestamp('dos_factor_activo_at')->nullable()->after('dos_factor_codigos');
        });

        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $table->foreignId('impersonado_por')->nullable()->after('user_agent')->constrained('users')->nullOnDelete()
                ->comment('Administrador que ingreso como este usuario (sesion de soporte)');
            $table->string('motivo_soporte', 300)->nullable()->after('impersonado_por');
            $table->boolean('recordar')->default(false)->after('motivo_soporte')->comment('Sesion con "Recordarme" (no aplica inactividad)');
        });

        Schema::table('registro_actividades', function (Blueprint $table) {
            $table->foreignId('impersonado_por')->nullable()->after('rol_id')->constrained('users')->nullOnDelete()
                ->comment('Si la accion se hizo en una sesion de soporte, el administrador real');
        });

        Schema::create('password_historial', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users');
            $table->string('password')->comment('Hash de una contrasena anterior');
            $table->timestamp('created_at')->nullable();

            $table->index(['user_id', 'id']);
        });

        Schema::create('ip_bloqueadas', function (Blueprint $table) {
            $table->id();
            $table->string('ip', 45);
            $table->string('motivo', 300);
            $table->timestamp('hasta')->nullable()->comment('NULL = sin fecha de fin');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('deleted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index('ip');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ip_bloqueadas');
        Schema::dropIfExists('password_historial');
        Schema::table('registro_actividades', fn (Blueprint $t) => $t->dropConstrainedForeignId('impersonado_por'));
        Schema::table('personal_access_tokens', function (Blueprint $t) {
            $t->dropConstrainedForeignId('impersonado_por');
            $t->dropColumn(['motivo_soporte', 'recordar']);
        });
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['dos_factor_secreto', 'dos_factor_codigos', 'dos_factor_activo_at']));
    }
};
