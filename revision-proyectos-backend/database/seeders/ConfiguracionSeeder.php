<?php

namespace Database\Seeders;

use App\Models\Configuracion as ConfiguracionModelo;
use App\Services\Configuracion;
use Illuminate\Database\Seeder;

class ConfiguracionSeeder extends Seeder
{
    /** Texto base de la politica de privacidad; la institucion lo adapta en Configuracion general. */
    public const POLITICA_INICIAL = '<p>La institución trata los datos personales que usted registra en este sistema (nombres, documento de identidad, '
        .'correo, teléfono, foto y currículum) solo para gestionar los proyectos en los que participa, de acuerdo con la '
        .'Ley N.° 29733, Ley de Protección de Datos Personales, y su reglamento.</p>'
        .'<p>Sus datos no se publican en el portal público ni se comparten con terceros ajenos a los proyectos. Puede pedir '
        .'su acceso, rectificación, cancelación u oposición escribiendo al correo de contacto de la institución.</p>';

    /** [clave, valor, tipo, grupo, descripcion, es_publica] */
    public static function valores(): array
    {
        $tarjetas = json_encode([
            ['icono' => 'Layers', 'titulo' => 'Fases', 'texto' => 'Seguimiento por fases con aprobación y calificación'],
            ['icono' => 'FileCheck2', 'titulo' => 'Entregables', 'texto' => 'Revisión con observaciones e historial de versiones'],
            ['icono' => 'Award', 'titulo' => 'Constancias', 'texto' => 'Emisión y verificación pública con código'],
        ], JSON_UNESCAPED_UNICODE);

        return [
            ['institucion.nombre_sistema', 'Sistema de Revisión de Proyectos', 'texto', 'institucion', 'Nombre del sistema', true],
            ['institucion.nombre', 'Institución', 'texto', 'institucion', 'Nombre de la institución', true],
            ['institucion.sigla', 'SRP', 'texto', 'institucion', 'Sigla que se muestra cuando no hay logo', true],
            ['institucion.logo', null, 'texto', 'institucion', 'Ruta del logo', true],
            ['institucion.desarrollado_por', 'Realizado por INTELECTALAB', 'texto', 'institucion', 'Texto "Realizado por" del pie del login', true],
            ['institucion.desarrollado_url', 'https://intelectalab.com', 'texto', 'institucion', 'Dirección URL del desarrollador (enlace al pie)', true],
            ['login.titulo', 'Revisión de proyectos,', 'texto', 'login', 'Primera línea del título del login', true],
            ['login.titulo_resaltado', 'con orden y evidencia.', 'texto', 'login', 'Segunda línea del título, en color de acento', true],
            ['login.descripcion', 'Plataforma para dar seguimiento a proyectos: fases, entregables, calificaciones y constancias en un solo lugar.', 'texto', 'login', 'Texto bajo el título del login', true],
            ['login.tarjetas', $tarjetas, 'json', 'login', 'Tarjetas informativas del login (icono, título, texto)', true],
            ['apariencia.color_primario', '#1D4F91', 'color', 'apariencia', 'Color principal de botones, enlaces y menú activo', true],
            ['apariencia.color_acento', '#D97706', 'color', 'apariencia', 'Color de acento (ámbar)', true],
            ['seguridad.intentos_maximos', '5', 'numero', 'seguridad', 'Intentos fallidos antes de bloquear la cuenta', false],
            ['seguridad.minutos_bloqueo', '30', 'numero', 'seguridad', 'Minutos que dura el bloqueo por intentos fallidos', false],
            ['sesion.horas_duracion', '12', 'numero', 'seguridad', 'Horas que dura una sesión sin "Recordarme"', false],
            ['sesion.dias_recordar', '30', 'numero', 'seguridad', 'Días que dura una sesión con "Recordarme"', false],

            // Etapa 2
            ['institucion.direccion', null, 'texto', 'institucion', 'Dirección de la institución (documentos PDF)', true],
            ['institucion.telefono', null, 'texto', 'institucion', 'Teléfono de la institución', true],
            ['institucion.correo', null, 'texto', 'institucion', 'Correo de contacto de la institución', true],
            ['institucion.pie_pdf', null, 'texto', 'institucion', 'Texto al pie de los documentos PDF', false],
            ['correo.activo', '0', 'booleano', 'correo', 'Usar este servidor de correo (si no, se usa el del archivo .env)', false],
            ['correo.host', null, 'texto', 'correo', 'Servidor SMTP', false],
            ['correo.puerto', '587', 'numero', 'correo', 'Puerto SMTP', false],
            ['correo.cifrado', 'tls', 'texto', 'correo', 'Cifrado: tls, ssl o ninguno', false],
            ['correo.usuario', null, 'texto', 'correo', 'Usuario SMTP', false],
            ['correo.password', null, 'secreto', 'correo', 'Contraseña SMTP (se guarda cifrada)', false],
            ['correo.remitente_correo', null, 'texto', 'correo', 'Correo que aparece como remitente', false],
            ['correo.remitente_nombre', null, 'texto', 'correo', 'Nombre que aparece como remitente', false],
            ['consultas.ruc_activa', '0', 'booleano', 'consultas', 'Consulta de RUC en línea', false],
            ['consultas.dni_activa', '0', 'booleano', 'consultas', 'Consulta de DNI en línea', false],
            ['consultas.proveedor', 'apis_net_pe', 'texto', 'consultas', 'Proveedor de consultas: apis_net_pe o decolecta', false],
            ['consultas.token', null, 'secreto', 'consultas', 'Token del proveedor (se guarda cifrado)', false],

            // Etapa 4
            ['proyectos.prefijo_codigo', 'PIA', 'texto', 'proyectos', 'Prefijo del código de proyecto (PIA-AAAA-0000)', false],

            // Etapa 12
            ['hitos.umbral_cumplimiento', '70', 'numero', 'hitos', 'Cumplimiento mínimo (%) del informe de hito para aprobar una fase', false],
            ['hitos.exigir_informe', '1', 'booleano', 'hitos', 'Exigir el informe de hito presentado para aprobar una fase', false],

            // Etapa 11
            ['proyectos.exigir_documentos_ejecucion', '1', 'booleano', 'proyectos', 'Exigir los documentos obligatorios (confidencialidad, propiedad intelectual y ética) para pasar a "En ejecución"', false],

            // Etapa 5
            ['semaforo.rojo_puntos', '15', 'numero', 'semaforo', 'Rojo si el avance real está más de N puntos por debajo del planificado', false],
            ['semaforo.ambar_puntos', '5', 'numero', 'semaforo', 'Ámbar si el avance real está N puntos o más por debajo del planificado', false],
            ['semaforo.ambar_dias', '5', 'numero', 'semaforo', 'Ámbar si un entregable obligatorio vence en N días o menos', false],

            // Etapa 8
            ['constancias.prefijo_codigo', 'CST', 'texto', 'constancias', 'Prefijo del código de constancia (CST-AAAA-0000)', false],
            ['constancias.titulo', 'Constancia de culminación de proyecto de investigación aplicada', 'texto', 'constancias', 'Título impreso en la constancia', false],
            ['constancias.firmante_nombre', null, 'texto', 'constancias', 'Nombre de quien firma la constancia', false],
            ['constancias.firmante_cargo', null, 'texto', 'constancias', 'Cargo de quien firma la constancia', false],
            ['portal.activo', '1', 'booleano', 'portal', 'Mostrar el portal público de proyectos', true],
            ['portal.titulo', 'Consulte el estado de los proyectos de investigación aplicada', 'texto', 'portal', 'Título principal del portal público', false],
            ['portal.descripcion', 'Proyectos desarrollados con empresas y entidades del Estado. Busque por código, título o entidad y vea en qué fase se encuentra cada uno.', 'texto', 'portal', 'Texto de presentación del portal público', false],

            // Etapa 9
            ['seguridad.password_longitud', '10', 'numero', 'seguridad', 'Longitud mínima de la contraseña', false],
            ['seguridad.password_mayusculas', '1', 'booleano', 'seguridad', 'Exigir mayúsculas y minúsculas', false],
            ['seguridad.password_numeros', '1', 'booleano', 'seguridad', 'Exigir números', false],
            ['seguridad.password_simbolos', '1', 'booleano', 'seguridad', 'Exigir símbolos', false],
            ['seguridad.password_caducidad_dias', '90', 'numero', 'seguridad', 'Días de vigencia de la contraseña (0 = no vence)', false],
            ['seguridad.password_historial', '5', 'numero', 'seguridad', 'Cuántas contraseñas anteriores no se pueden repetir (0 = sin control)', false],
            ['seguridad.inactividad_minutos', '30', 'numero', 'seguridad', 'Minutos sin actividad que cierran la sesión (0 = no se cierra); no aplica a "Recordarme"', false],
            ['seguridad.2fa_roles', '[]', 'json', 'seguridad', 'Perfiles que deben usar doble factor (2FA)', false],

            // Etapa 14
            ['institucion.politica_privacidad', self::POLITICA_INICIAL, 'html', 'institucion', 'Política de privacidad y tratamiento de datos personales (Ley 29733); vacía = no se pide aceptarla', false],
            ['institucion.politica_version', '1', 'texto', 'institucion', 'Versión de la política; al cambiarla todos deben aceptarla de nuevo', false],
            ['seguridad.ip_intentos_maximos', '20', 'numero', 'seguridad', 'Intentos fallidos desde una misma IP que la bloquean (0 = no se bloquea)', false],
            ['seguridad.ip_ventana_minutos', '15', 'numero', 'seguridad', 'Minutos en los que se cuentan los intentos fallidos de una IP', false],
            ['seguridad.ip_minutos_bloqueo', '60', 'numero', 'seguridad', 'Minutos que dura el bloqueo automático de una IP', false],

            // Personalizacion visual (CAMBIO 020)
            ['apariencia.logo_oscuro', null, 'texto', 'apariencia', 'Ruta del logo para fondo oscuro (opcional; si falta se usa el logo sobre una placa clara)', true],
            ['apariencia.favicon', null, 'texto', 'apariencia', 'Ruta del ícono de la pestaña (PNG o ICO); vacío = se usa el logo', true],
            ['apariencia.tipografia', 'inter', 'texto', 'apariencia', 'Tipografía: inter, source_sans, nunito_sans o sistema', true],
            ['apariencia.radio', 'suave', 'texto', 'apariencia', 'Esquinas: cuadrado, suave o redondeado', true],
            ['login.fondo', 'cuadricula', 'texto', 'login', 'Fondo del panel del login: cuadricula, puntos, ondas, liso o imagen', true],
            ['login.fondo_imagen', null, 'texto', 'login', 'Ruta de la imagen de fondo del panel del login', true],
            ['login.panel_posicion', 'izquierda', 'texto', 'login', 'Posición del panel de presentación: izquierda o derecha', true],
            ['login.mostrar_perfiles', '1', 'booleano', 'login', 'Mostrar la elección de perfil en el login (si no, se ingresa con el primer perfil del usuario)', true],
            ['login.aviso_texto', null, 'texto', 'login', 'Aviso temporal del login (por ejemplo, mantenimiento programado)', true],
            ['login.aviso_hasta', null, 'texto', 'login', 'Fecha y hora de fin del aviso (hora de Lima, AAAA-MM-DD HH:MM)', true],
            ['portal.encabezado_propio', '0', 'booleano', 'portal', 'Usar un encabezado propio en el portal público', true],
            ['portal.encabezado_titulo', null, 'texto', 'portal', 'Título del encabezado propio del portal', true],
            ['portal.encabezado_subtitulo', null, 'texto', 'portal', 'Subtítulo del encabezado propio del portal', true],
            ['portal.sitio_web', null, 'texto', 'portal', 'Enlace al sitio web de la institución (pie del portal)', true],
            ['portal.contacto', null, 'texto', 'portal', 'Contacto del pie del portal: correo o dirección web (vacío = correo de la institución)', true],
            ['portal.mostrar_politica', '1', 'booleano', 'portal', 'Mostrar el enlace a la política de privacidad en el pie del portal', true],
            ['pdf.franjas', '1', 'booleano', 'pdf', 'Franjas con el color principal arriba y abajo de los PDF', false],
            ['constancias.firma_imagen', null, 'texto', 'constancias', 'Ruta de la firma escaneada que se imprime en las constancias', false],
        ];
    }

    public function run(): void
    {
        foreach (self::valores() as [$clave, $valor, $tipo, $grupo, $descripcion, $publica]) {
            ConfiguracionModelo::firstOrCreate(['clave' => $clave], [
                'valor' => $valor,
                'tipo' => $tipo,
                'grupo' => $grupo,
                'descripcion' => $descripcion,
                'es_publica' => $publica,
            ]);
        }

        Configuracion::limpiar();
    }
}
