<?php

namespace Database\Seeders;

use App\Models\Etiqueta;
use App\Services\Etiquetas;
use Illuminate\Database\Seeder;

class EtiquetaSeeder extends Seeder
{
    /** [clave, grupo, singular, plural, genero, descripcion] */
    public const ETIQUETAS = [
        ['rol.administrador', 'Roles', 'Administrador', 'Administradores', 'm', 'Nombre del rol que administra el sistema'],
        ['rol.jefe', 'Roles', 'Jefe', 'Jefes', 'm', 'Rol que revisa, califica y aprueba (antes Asesor)'],
        ['rol.consultor', 'Roles', 'Consultor', 'Consultores', 'm', 'Rol que ejecuta y envía avances (antes Investigador)'],

        ['termino.proyecto', 'Términos', 'Proyecto', 'Proyectos', 'm', 'Unidad principal de trabajo'],
        ['termino.fase', 'Términos', 'Fase', 'Fases', 'f', 'Etapa de un proyecto'],
        ['termino.entregable', 'Términos', 'Entregable', 'Entregables', 'm', 'Producto que se revisa en cada fase'],
        ['termino.entidad', 'Términos', 'Entidad', 'Entidades', 'f', 'Empresa o institución con la que se trabaja'],
        ['termino.contacto', 'Términos', 'Contacto', 'Contactos', 'm', 'Persona de contacto de la entidad'],
        ['termino.acta', 'Términos', 'Acta', 'Actas', 'f', 'Acta de reunión de monitoreo'],
        ['termino.indicador', 'Términos', 'Indicador', 'Indicadores', 'm', 'Indicador de resultado del proyecto'],
        ['termino.constancia', 'Términos', 'Constancia', 'Constancias', 'f', 'Constancia de culminación'],
        ['termino.usuario', 'Términos', 'Usuario', 'Usuarios', 'm', 'Persona con acceso al sistema'],
        ['termino.rol', 'Términos', 'Rol', 'Roles', 'm', 'Perfil de acceso'],

        ['cargo.jefe_principal', 'Cargos en el proyecto', 'Jefe principal', 'Jefes principales', 'm', 'Responsable de aprobar fases'],
        ['cargo.co_jefe', 'Cargos en el proyecto', 'Co-jefe', 'Co-jefes', 'm', 'Apoya al jefe principal'],
        ['cargo.consultor_principal', 'Cargos en el proyecto', 'Consultor principal', 'Consultores principales', 'm', 'Responsable de los entregables'],
        ['cargo.co_consultor', 'Cargos en el proyecto', 'Co-consultor', 'Co-consultores', 'm', 'Integrante del equipo de consultores'],

        ['menu.panel', 'Menú', 'Panel', 'Paneles', 'm', 'Pantalla de inicio'],
        ['menu.usuarios', 'Menú', 'Usuarios', 'Usuarios', 'm', 'Gestión de usuarios'],
        ['menu.roles', 'Menú', 'Roles y permisos', 'Roles y permisos', 'm', 'Roles y matriz de permisos'],
        ['menu.etiquetas', 'Menú', 'Etiquetas', 'Etiquetas', 'f', 'Edición de etiquetas globales'],
        ['menu.actividad', 'Menú', 'Historial de actividad', 'Historial de actividad', 'm', 'Quién hizo qué y cuándo'],
        ['menu.papelera', 'Menú', 'Papelera', 'Papelera', 'f', 'Registros eliminados que se pueden restaurar'],

        ['campo.tipo_documento', 'Campos', 'Tipo de documento', 'Tipos de documento', 'm', 'Formulario de usuarios'],
        ['campo.numero_documento', 'Campos', 'Número de documento', 'Números de documento', 'm', 'Formulario de usuarios'],
        ['campo.nombres', 'Campos', 'Nombres', 'Nombres', 'm', 'Formulario de usuarios'],
        ['campo.apellidos', 'Campos', 'Apellidos', 'Apellidos', 'm', 'Formulario de usuarios'],
        ['campo.email', 'Campos', 'Correo electrónico', 'Correos electrónicos', 'm', 'Formulario de usuarios'],
        ['campo.username', 'Campos', 'Usuario', 'Usuarios', 'm', 'Nombre de usuario para iniciar sesión'],
        ['campo.celular', 'Campos', 'Celular', 'Celulares', 'm', 'Formulario de usuarios'],
        ['campo.telefono', 'Campos', 'Teléfono', 'Teléfonos', 'm', 'Formulario de usuarios'],

        // Etapa 2
        ['termino.catalogo', 'Términos', 'Catálogo', 'Catálogos', 'm', 'Lista editable usada en formularios y filtros'],
        ['termino.elemento_catalogo', 'Términos', 'Elemento de catálogo', 'Elementos de catálogo', 'm', 'Opción dentro de un catálogo'],
        ['menu.entidades', 'Menú', 'Entidades y contactos', 'Entidades y contactos', 'f', 'Registro de entidades'],
        ['menu.catalogos', 'Menú', 'Catálogos', 'Catálogos', 'm', 'Listas editables'],
        ['menu.configuracion', 'Menú', 'Configuración general', 'Configuración general', 'f', 'Datos de la institución, apariencia y seguridad'],
        ['menu.correo', 'Menú', 'Correo de envío', 'Correo de envío', 'm', 'Servidor de correo (solo superadministrador)'],
        ['campo.ruc', 'Campos', 'RUC', 'RUC', 'm', 'Formulario de entidades'],
        ['campo.razon_social', 'Campos', 'Razón social', 'Razones sociales', 'f', 'Formulario de entidades'],
        ['campo.nombre_comercial', 'Campos', 'Nombre comercial', 'Nombres comerciales', 'm', 'Formulario de entidades'],
        ['campo.tipo_entidad', 'Campos', 'Tipo de entidad', 'Tipos de entidad', 'm', 'Formulario de entidades'],
        ['campo.sector', 'Campos', 'Sector', 'Sectores', 'm', 'Formulario de entidades'],
        ['campo.direccion', 'Campos', 'Dirección', 'Direcciones', 'f', 'Formulario de entidades'],
        ['campo.ubicacion', 'Campos', 'Ubicación', 'Ubicaciones', 'f', 'Departamento / provincia / distrito'],
        ['campo.pagina_web', 'Campos', 'Página web', 'Páginas web', 'f', 'Formulario de entidades'],
        ['campo.cargo', 'Campos', 'Cargo', 'Cargos', 'm', 'Cargo del contacto en la entidad'],

        // Etapa 3
        ['termino.archivo', 'Términos', 'Archivo', 'Archivos', 'm', 'Archivo subido al sistema'],
        ['menu.perfil', 'Menú', 'Mi perfil', 'Mi perfil', 'm', 'Datos propios de cada persona'],
        ['campo.area', 'Campos', 'Área', 'Áreas', 'f', 'Área de conocimiento (jefe y consultor)'],
        ['campo.temas', 'Campos', 'Temas que domina', 'Temas que domina', 'm', 'Temas del jefe'],
        ['campo.tipo_centro', 'Campos', 'Tipo de centro de estudios', 'Tipos de centro de estudios', 'm', 'Perfil del consultor'],
        ['campo.centro_estudios', 'Campos', 'Centro de estudios', 'Centros de estudio', 'm', 'Perfil del consultor'],
        ['campo.especialidad', 'Campos', 'Especialidad', 'Especialidades', 'f', 'Perfil del consultor'],
        ['campo.cv', 'Campos', 'Currículum', 'Currículums', 'm', 'CV en PDF o Word'],

        // Etapa 4
        ['menu.proyectos', 'Menú', 'Proyectos', 'Proyectos', 'm', 'Listado y detalle de proyectos'],
        ['menu.fases', 'Menú', 'Fases y rúbricas', 'Fases y rúbricas', 'f', 'Plantilla de fases y rúbricas de calificación'],
        ['termino.rubrica', 'Términos', 'Rúbrica', 'Rúbricas', 'f', 'Criterios para calificar'],
        ['termino.documento', 'Términos', 'Documento', 'Documentos', 'm', 'Documento general de un proyecto'],
        ['termino.conflicto', 'Términos', 'Conflicto de interés', 'Conflictos de interés', 'm', 'Declaración del jefe al ser asignado'],
        ['campo.codigo', 'Campos', 'Código', 'Códigos', 'm', 'Código del proyecto'],
        ['campo.titulo', 'Campos', 'Título', 'Títulos', 'm', 'Título del proyecto'],
        ['campo.categoria', 'Campos', 'Categoría', 'Categorías', 'f', 'Categoría del proyecto'],
        ['campo.resumen', 'Campos', 'Resumen', 'Resúmenes', 'm', 'Resumen público del proyecto'],
        ['campo.objetivo_general', 'Campos', 'Objetivo general', 'Objetivos generales', 'm', 'Formulario de proyectos'],
        ['campo.objetivos_especificos', 'Campos', 'Objetivos específicos', 'Objetivos específicos', 'm', 'Formulario de proyectos'],
        ['campo.fecha_inicio', 'Campos', 'Fecha de inicio', 'Fechas de inicio', 'f', 'Formulario de proyectos'],
        ['campo.fecha_fin', 'Campos', 'Fecha de fin', 'Fechas de fin', 'f', 'Formulario de proyectos'],

        // Etapa 5
        ['menu.entregables', 'Menú', 'Entregables', 'Entregables', 'm', 'Bandeja de entregables y consultas'],
        ['termino.consulta', 'Términos', 'Consulta', 'Consultas', 'f', 'Hilo de consulta dentro de un proyecto'],
        ['termino.calificacion', 'Términos', 'Calificación', 'Calificaciones', 'f', 'Nota con rúbrica'],
        ['termino.semaforo', 'Términos', 'Semáforo', 'Semáforos', 'm', 'Indicador de riesgo del proyecto'],

        // Etapa 6
        ['menu.actas', 'Menú', 'Actas de reunión', 'Actas de reunión', 'f', 'Actas de monitoreo de todos los proyectos'],
        ['termino.cronograma', 'Términos', 'Cronograma', 'Cronogramas', 'm', 'Actividades e hitos del proyecto'],
        ['termino.actividad', 'Términos', 'Actividad', 'Actividades', 'f', 'Actividad del cronograma'],
        ['termino.hito', 'Términos', 'Hito', 'Hitos', 'm', 'Fecha clave del cronograma'],
        ['termino.acuerdo', 'Términos', 'Acuerdo', 'Acuerdos', 'm', 'Compromiso registrado en un acta'],
        ['termino.medicion', 'Términos', 'Medición', 'Mediciones', 'f', 'Valor medido de un indicador'],

        // Etapa 7
        ['menu.notificaciones', 'Menú', 'Notificaciones', 'Notificaciones', 'f', 'Avisos de cada persona y sus preferencias de correo'],

        // Etapa 8
        ['menu.reportes', 'Menú', 'Reportes', 'Reportes', 'm', 'Reportes predefinidos en Excel y PDF'],
        ['menu.portal', 'Menú', 'Portal público', 'Portal público', 'm', 'Consulta pública de proyectos y constancias'],

        // Etapa 9
        ['menu.seguridad', 'Menú', 'Administrador de seguridad', 'Administrador de seguridad', 'm', 'Política de acceso, sesiones, bloqueos y doble factor'],

        // Etapa 10
        ['termino.tipo_proyecto', 'Términos', 'Tipo de proyecto', 'Tipos de proyecto', 'm', 'Clase de proyecto con su propia plantilla de fases'],
        ['campo.linea_investigacion', 'Campos', 'Línea de investigación', 'Líneas de investigación', 'f', 'Formulario de proyectos'],
        ['modulo.contraparte', 'Módulos opcionales', 'Contraparte', 'Contrapartes', 'f', 'Usuario de la entidad que da conformidad'],
        ['modulo.etica', 'Módulos opcionales', 'Ética', 'Ética', 'f', 'Proyectos que involucran personas'],
        ['modulo.trl', 'Módulos opcionales', 'TRL', 'TRL', 'm', 'Nivel de madurez tecnológica (1 a 9)'],
        ['modulo.visitas', 'Módulos opcionales', 'Visita de campo', 'Visitas de campo', 'f', 'Actas de visitas programadas o sin aviso'],
        ['modulo.ctivitae', 'Módulos opcionales', 'CTI Vitae y ORCID', 'CTI Vitae y ORCID', 'm', 'Datos de investigador en el perfil'],
        // Etapa 12
        ['termino.informe_hito', 'Términos', 'Informe de hito', 'Informes de hito', 'm', 'Informe que cierra una fase y mide sus indicadores'],
        ['termino.resultado', 'Términos', 'Resultado', 'Resultados', 'm', 'Producto que deja el proyecto (artículo, prototipo, software...)'],
        // Etapa 13
        ['rol.contraparte', 'Roles', 'Contraparte', 'Contrapartes', 'f', 'Persona de la entidad que otorga u observa conformidades'],
        ['termino.conformidad', 'Términos', 'Conformidad', 'Conformidades', 'f', 'Aprobación de la entidad sobre un entregable, un resultado o el cierre'],
    ];

    public function run(): void
    {
        foreach (self::ETIQUETAS as $orden => [$clave, $grupo, $singular, $plural, $genero, $descripcion]) {
            // firstOrCreate: si la etiqueta ya existe no se pisa lo que el usuario edito.
            Etiqueta::firstOrCreate(['clave' => $clave], [
                'grupo' => $grupo,
                'singular' => $singular,
                'plural' => $plural,
                'genero' => $genero,
                'singular_original' => $singular,
                'plural_original' => $plural,
                'genero_original' => $genero,
                'descripcion' => $descripcion,
                'orden' => $orden + 1,
            ]);
        }

        Etiquetas::limpiar();
    }
}
