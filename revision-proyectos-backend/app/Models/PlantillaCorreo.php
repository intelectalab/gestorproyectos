<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class PlantillaCorreo extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'plantillas_correo';

    protected string $moduloActividad = 'correo';
    protected string $tipoActividad = 'la plantilla de correo';

    protected $fillable = [
        'codigo',
        'nombre',
        'categoria',
        'descripcion',
        'asunto',
        'contenido_html',
        'variables',
        'activo',
        'created_by',
        'updated_by',
        'deleted_by',
    ];

    protected function casts(): array
    {
        return [
            'variables' => 'array',
            'activo' => 'boolean',
        ];
    }

    /** Correos que no se pueden apagar: sin ellos nadie podria recuperar su acceso. */
    public const OBLIGATORIAS = ['recuperar_password'];

    /** Empiezan apagadas: enviar la contrasena temporal por correo lo decide el superadministrador. */
    public const APAGADAS_AL_INICIO = ['bienvenida_usuario'];

    /**
     * Plantillas predeterminadas del sistema con textos profesionales y variables.
     */
    public const PREDETERMINADAS = [
        'recuperar_password' => [
            'nombre' => 'Restablecimiento de contraseña',
            'categoria' => 'cuentas',
            'descripcion' => 'Enlace seguro temporal enviado a quien solicita recuperar el acceso a su cuenta.',
            'asunto' => 'Restablecer su contraseña - {sistema}',
            'variables' => [
                ['clave' => '{nombres}', 'descripcion' => 'Nombres del usuario', 'ejemplo' => 'Juan Carlos'],
                ['clave' => '{apellidos}', 'descripcion' => 'Apellidos del usuario', 'ejemplo' => 'Pérez Quispe'],
                ['clave' => '{usuario}', 'descripcion' => 'Nombre de usuario en la plataforma', 'ejemplo' => 'jperez'],
                ['clave' => '{enlace}', 'descripcion' => 'Enlace seguro para definir una nueva contraseña', 'ejemplo' => 'https://gestor.eggp.edu.pe/nueva-password?token=xyz'],
                ['clave' => '{minutos}', 'descripcion' => 'Vigencia del enlace en minutos', 'ejemplo' => '60'],
                ['clave' => '{sistema}', 'descripcion' => 'Nombre del sistema', 'ejemplo' => 'Gestor de Proyectos'],
                ['clave' => '{institucion}', 'descripcion' => 'Nombre de la institución', 'ejemplo' => 'Escuela de Gobierno y Gestión Pública'],
                ['clave' => '{sigla}', 'descripcion' => 'Sigla institucional', 'ejemplo' => 'EGGP'],
            ],
            'contenido_html' => '<p>Hola, <strong>{nombres}</strong>:</p><p>Recibimos una solicitud para restablecer la contraseña de su cuenta <strong>{usuario}</strong> en <strong>{sistema}</strong>.</p><p>Haga clic en el botón a continuación para ingresar una nueva contraseña. Por su seguridad, este enlace es válido por <strong>{minutos} minutos</strong> y solo puede utilizarse una vez:</p><p style="text-align: center; margin: 28px 0;"><a href="{enlace}" style="display: inline-block; padding: 12px 28px; background-color: #1D4F91; color: #ffffff; text-decoration: none; font-weight: bold; border-radius: 8px;">Restablecer mi contraseña</a></p><p style="color: #64748b; font-size: 13px; line-height: 1.5;">Si usted no solicitó este cambio, puede ignorar este mensaje; su contraseña actual permanecerá segura e inalterada.</p>',
        ],
        'bienvenida_usuario' => [
            'nombre' => 'Bienvenida y credenciales de acceso',
            'categoria' => 'cuentas',
            'descripcion' => 'Correo de bienvenida enviado al registrar un nuevo usuario con su contraseña inicial.',
            'asunto' => 'Bienvenido a {sistema} - Sus credenciales de acceso',
            'variables' => [
                ['clave' => '{nombres}', 'descripcion' => 'Nombres del usuario', 'ejemplo' => 'María Elena'],
                ['clave' => '{apellidos}', 'descripcion' => 'Apellidos del usuario', 'ejemplo' => 'Rodríguez Flores'],
                ['clave' => '{usuario}', 'descripcion' => 'Nombre de usuario para iniciar sesión', 'ejemplo' => 'mrodriguez'],
                ['clave' => '{password_temporal}', 'descripcion' => 'Contraseña temporal asignada', 'ejemplo' => 'Clave#2026!'],
                ['clave' => '{enlace_login}', 'descripcion' => 'Enlace a la pantalla de ingreso', 'ejemplo' => 'https://gestor.eggp.edu.pe/login'],
                ['clave' => '{sistema}', 'descripcion' => 'Nombre del sistema', 'ejemplo' => 'Gestor de Proyectos'],
                ['clave' => '{institucion}', 'descripcion' => 'Nombre de la institución', 'ejemplo' => 'Escuela de Gobierno y Gestión Pública'],
            ],
            'contenido_html' => '<p>Estimado/a <strong>{nombres}</strong>:</p><p>Le damos la más cordial bienvenida a <strong>{sistema}</strong> ({institucion}). Su cuenta ha sido creada exitosamente con los siguientes datos de acceso:</p><div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 18px 0;"><p style="margin: 4px 0;"><strong>Usuario:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">{usuario}</code></p><p style="margin: 4px 0;"><strong>Contraseña temporal:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">{password_temporal}</code></p></div><p>Por razones de seguridad, al ingresar por primera vez se le solicitará cambiar su contraseña temporal por una personal y segura.</p><p style="text-align: center; margin: 28px 0;"><a href="{enlace_login}" style="display: inline-block; padding: 12px 28px; background-color: #1D4F91; color: #ffffff; text-decoration: none; font-weight: bold; border-radius: 8px;">Ingresar a la plataforma</a></p>',
        ],
        'notificacion_general' => [
            'nombre' => 'Notificación general del sistema',
            'categoria' => 'general',
            'descripcion' => 'Aviso general enviado ante cambios de estado, novedades y recordatorios de proyectos.',
            'asunto' => '{sigla} - {titulo}',
            'variables' => [
                ['clave' => '{nombres}', 'descripcion' => 'Nombres del destinatario', 'ejemplo' => 'Carlos'],
                ['clave' => '{titulo}', 'descripcion' => 'Título del aviso o novedad', 'ejemplo' => 'Se aprobó la Fase 2 del proyecto'],
                ['clave' => '{mensaje}', 'descripcion' => 'Texto detallado del aviso', 'ejemplo' => 'La revisión de los entregables fue completada exitosamente sin observaciones pendientes.'],
                ['clave' => '{proyecto}', 'descripcion' => 'Código y nombre del proyecto asociado', 'ejemplo' => 'PIA-2026-0001 · Modernización del Sistema de Salud'],
                ['clave' => '{enlace}', 'descripcion' => 'Enlace para ver el detalle en la plataforma', 'ejemplo' => 'https://gestor.eggp.edu.pe/proyectos/12'],
                ['clave' => '{sistema}', 'descripcion' => 'Nombre del sistema', 'ejemplo' => 'Gestor de Proyectos'],
                ['clave' => '{institucion}', 'descripcion' => 'Nombre de la institución', 'ejemplo' => 'Escuela de Gobierno y Gestión Pública'],
                ['clave' => '{sigla}', 'descripcion' => 'Sigla institucional', 'ejemplo' => 'EGGP'],
            ],
            'contenido_html' => '<p>Hola, <strong>{nombres}</strong>:</p><h2 style="color: #0f172a; font-size: 18px; margin: 16px 0 8px; line-height: 1.4;">{titulo}</h2><div style="font-size: 15px; line-height: 1.6; color: #334155; margin-bottom: 16px;"><p>{mensaje}</p></div><div style="background-color: #f1f5f9; border-radius: 6px; padding: 10px 14px; font-size: 13px; color: #475569; margin: 16px 0;"><strong>Proyecto:</strong> {proyecto}</div><p style="text-align: center; margin: 28px 0;"><a href="{enlace}" style="display: inline-block; padding: 12px 28px; background-color: #1D4F91; color: #ffffff; text-decoration: none; font-weight: bold; border-radius: 8px;">Abrir en el sistema</a></p>',
        ],
        'proyecto_asignado' => [
            'nombre' => 'Asignación a equipo de proyecto',
            'categoria' => 'proyectos',
            'descripcion' => 'Notificación enviada cuando una persona es incorporada al equipo de trabajo de un proyecto.',
            'asunto' => 'Asignación al proyecto: {proyecto}',
            'variables' => [
                ['clave' => '{nombres}', 'descripcion' => 'Nombres del destinatario', 'ejemplo' => 'Ana Lucía'],
                ['clave' => '{proyecto}', 'descripcion' => 'Código y título del proyecto', 'ejemplo' => 'PIA-2026-0003 · Inteligencia Artificial en Educación'],
                ['clave' => '{rol_proyecto}', 'descripcion' => 'Rol desempeñado en el proyecto', 'ejemplo' => 'Jefe de Proyecto Principal'],
                ['clave' => '{enlace}', 'descripcion' => 'Enlace al proyecto', 'ejemplo' => 'https://gestor.eggp.edu.pe/proyectos/3'],
                ['clave' => '{sistema}', 'descripcion' => 'Nombre del sistema', 'ejemplo' => 'Gestor de Proyectos'],
                ['clave' => '{institucion}', 'descripcion' => 'Nombre de la institución', 'ejemplo' => 'Escuela de Gobierno y Gestión Pública'],
            ],
            'contenido_html' => '<p>Hola, <strong>{nombres}</strong>:</p><p>Ha sido asignado/a al equipo del proyecto como <strong>{rol_proyecto}</strong>:</p><div style="background-color: #f1f5f9; border-left: 4px solid #1D4F91; padding: 14px 18px; margin: 18px 0; border-radius: 0 8px 8px 0;"><h3 style="margin: 0; font-size: 16px; color: #0f172a; line-height: 1.4;">{proyecto}</h3></div><p>Ya puede ingresar a la plataforma para coordinar con el equipo, planificar las actividades y revisar los entregables requeridos.</p><p style="text-align: center; margin: 28px 0;"><a href="{enlace}" style="display: inline-block; padding: 12px 28px; background-color: #1D4F91; color: #ffffff; text-decoration: none; font-weight: bold; border-radius: 8px;">Ver proyecto</a></p>',
        ],
        'entregable_aviso' => [
            'nombre' => 'Aviso y vencimiento de entregables',
            'categoria' => 'entregables',
            'descripcion' => 'Avisos sobre asignaciones, revisiones, observaciones o vencimiento inminente de entregables.',
            'asunto' => 'Aviso de entregable: {entregable} - {proyecto}',
            'variables' => [
                ['clave' => '{nombres}', 'descripcion' => 'Nombres del destinatario', 'ejemplo' => 'Roberto'],
                ['clave' => '{entregable}', 'descripcion' => 'Nombre del entregable', 'ejemplo' => 'Informe de Diagnóstico Inicial'],
                ['clave' => '{proyecto}', 'descripcion' => 'Código y título del proyecto', 'ejemplo' => 'PIA-2026-0002 · Automatización de Trámites'],
                ['clave' => '{estado}', 'descripcion' => 'Estado o motivo del aviso', 'ejemplo' => 'Observado para corrección'],
                ['clave' => '{mensaje}', 'descripcion' => 'Comentarios u observaciones adicionales', 'ejemplo' => 'Por favor subsanar los puntos 2 y 4 de la rúbrica antes de la fecha límite.'],
                ['clave' => '{enlace}', 'descripcion' => 'Enlace al entregable', 'ejemplo' => 'https://gestor.eggp.edu.pe/entregables/45'],
                ['clave' => '{sistema}', 'descripcion' => 'Nombre del sistema', 'ejemplo' => 'Gestor de Proyectos'],
            ],
            'contenido_html' => '<p>Hola, <strong>{nombres}</strong>:</p><p>Le informamos sobre una novedad en el entregable del proyecto <strong>{proyecto}</strong>:</p><div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 18px 0;"><p style="margin: 0 0 6px;"><strong>Entregable:</strong> {entregable}</p><p style="margin: 0 0 6px;"><strong>Estado:</strong> <span style="color: #d97706; font-weight: bold;">{estado}</span></p><div style="margin-top: 10px; color: #475569; font-size: 14px; line-height: 1.5;">{mensaje}</div></div><p style="text-align: center; margin: 28px 0;"><a href="{enlace}" style="display: inline-block; padding: 12px 28px; background-color: #1D4F91; color: #ffffff; text-decoration: none; font-weight: bold; border-radius: 8px;">Revisar entregable</a></p>',
        ],
        'seguridad_alerta' => [
            'nombre' => 'Alerta de seguridad y accesos',
            'categoria' => 'seguridad',
            'descripcion' => 'Aviso preventivo ante bloqueos por intentos fallidos, cambios de credenciales o ingresos sospechosos.',
            'asunto' => 'Alerta de seguridad: {motivo} - {sistema}',
            'variables' => [
                ['clave' => '{nombres}', 'descripcion' => 'Nombres del usuario', 'ejemplo' => 'Carlos Mendoza'],
                ['clave' => '{usuario}', 'descripcion' => 'Cuenta afectada', 'ejemplo' => 'cmendoza'],
                ['clave' => '{motivo}', 'descripcion' => 'Motivo de la alerta', 'ejemplo' => 'Cuenta bloqueada por múltiples intentos fallidos'],
                ['clave' => '{detalle}', 'descripcion' => 'Detalle del evento (IP, fecha y hora)', 'ejemplo' => 'Se registraron 5 intentos fallidos desde la IP 190.234.12.89 el 23/10/2026 a las 14:35.'],
                ['clave' => '{enlace}', 'descripcion' => 'Enlace para gestionar la seguridad', 'ejemplo' => 'https://gestor.eggp.edu.pe/mi-perfil'],
                ['clave' => '{sistema}', 'descripcion' => 'Nombre del sistema', 'ejemplo' => 'Gestor de Proyectos'],
            ],
            'contenido_html' => '<p>Hola, <strong>{nombres}</strong>:</p><div style="background-color: #fff1f2; border: 1px solid #fecdd3; border-radius: 8px; padding: 16px; margin: 18px 0; color: #9f1239;"><h3 style="margin: 0 0 8px; font-size: 16px; color: #be123c;">Aviso de seguridad en su cuenta</h3><p style="margin: 0 0 6px;"><strong>Motivo:</strong> {motivo}</p><p style="margin: 0; font-size: 13px; line-height: 1.5; color: #881337;">{detalle}</p></div><p style="font-size: 14px; line-height: 1.5; color: #334155;">Si fue usted quien realizó esta acción, puede desestimar este mensaje. En caso contrario, ingrese de inmediato para cambiar su contraseña o comuníquese con el administrador del sistema.</p><p style="text-align: center; margin: 28px 0;"><a href="{enlace}" style="display: inline-block; padding: 12px 28px; background-color: #be123c; color: #ffffff; text-decoration: none; font-weight: bold; border-radius: 8px;">Revisar mi cuenta</a></p>',
        ],
    ];

    /**
     * Obtiene una plantilla (desde la base de datos o su valor predeterminado).
     */
    public static function obtener(string $codigo): ?self
    {
        $plantilla = static::where('codigo', $codigo)->first();
        if ($plantilla) {
            return $plantilla;
        }

        if (! isset(self::PREDETERMINADAS[$codigo])) {
            return null;
        }

        // Si no existe en BD, crearla con los valores por defecto
        $def = self::PREDETERMINADAS[$codigo];
        return static::create([
            'codigo' => $codigo,
            'nombre' => $def['nombre'],
            'categoria' => $def['categoria'] ?? 'general',
            'descripcion' => $def['descripcion'],
            'asunto' => $def['asunto'],
            'contenido_html' => $def['contenido_html'],
            'variables' => $def['variables'],
            'activo' => ! in_array($codigo, self::APAGADAS_AL_INICIO, true),
        ]);
    }
}
