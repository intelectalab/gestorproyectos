<?php

namespace App\Services\Demo;

/**
 * Datos ficticios de la demostracion (EGGP). Nombres, documentos, RUC y entidades
 * son inventados; los correos usan el dominio demo.local para que nunca lleguen a nadie.
 */
class DatosDemo
{
    public const DOMINIO = 'demo.local';

    /** username => [nombres, apellidos, dni, celular] */
    public const ADMINISTRADOR = ['rvillanueva', 'Rosa Elena', 'Villanueva Paredes', '41827365', '987 412 305'];

    /** username => [nombres, apellidos, dni, celular, area, [temas]] */
    public const JEFES = [
        'lparedes' => ['Luis Alberto', 'Paredes Ríos', '40918273', '986 221 457', 'Ciencias Sociales', ['Investigación-acción', 'Mejora de procesos']],
        'msalas' => ['María Isabel', 'Salas Huamán', '42736481', '984 330 812', 'Ingeniería y Tecnología', ['Riego tecnificado', 'Estadística']],
        'rcardenas' => ['Ricardo', 'Cárdenas Flores', '43561928', '981 774 209', 'Ingeniería y Tecnología', ['Analítica educativa', 'Mejora de procesos']],
    ];

    /** username => [nombres, apellidos, dni, celular, tipo de centro, centro de estudios, especialidad, area] */
    public const CONSULTORES = [
        'aquispe' => ['Ana Lucía', 'Quispe Mamani', '70451236', '973 115 640', 'Universidad', 'Universidad Nacional Altoandina', 'Ingeniería ambiental', 'Ingeniería y Tecnología'],
        'phuaman' => ['Pedro Pablo', 'Huamán Torres', '71238459', '972 468 113', 'Universidad', 'Universidad Andina del Valle', 'Sociología', 'Ciencias Sociales'],
        'jflores' => ['Jorge Luis', 'Flores Ccori', '72384516', '971 902 387', 'Instituto', 'Instituto Tecnológico Público del Sur', 'Electrónica e instrumentación', 'Ingeniería y Tecnología'],
        'dcastillo' => ['Diana Carolina', 'Castillo Ramos', '73529164', '970 336 724', 'Universidad', 'Universidad Costa Verde', 'Ciencia de datos', 'Educación'],
        'krojas' => ['Karen Milagros', 'Rojas Vílchez', '74615283', '969 548 031', 'Universidad', 'Universidad Andina del Valle', 'Ingeniería de software', 'Ingeniería y Tecnología'],
        'mticona' => ['Miguel Ángel', 'Ticona Apaza', '75762814', '968 207 955', 'Universidad', 'Universidad Nacional Altoandina', 'Gestión pública', 'Ciencias Sociales'],
    ];

    /** Contraparte: contacto de la Municipalidad Provincial de Rio Claro. [username, nombres, apellidos, dni, celular] */
    public const CONTRAPARTE = ['cmendoza', 'Carlos Enrique', 'Mendoza Aguilar', '44892317', '964 512 870'];

    /**
     * clave => [base de RUC (10 digitos), razon social, nombre comercial, tipo, sector, distrito, direccion, telefono, correo,
     *           [[nombres, cargo, celular, principal], ...]]
     */
    public const ENTIDADES = [
        'rioclaro' => ['2099900101', 'Municipalidad Provincial de Río Claro', 'MPRC', 'Entidad gubernamental', 'Gestión pública', '120101',
            'Jr. Real 450, Plaza de Armas', '064 231 405', 'mesadepartes', [
                ['Carlos Enrique Mendoza Aguilar', 'Gerente de Servicios a la Ciudad', '964 512 870', true],
                ['Lucía Fernanda Soto Rivera', 'Subgerente de Gestión Ambiental', '964 300 118', false],
            ]],
        'esperanza' => ['2099900202', 'Municipalidad Distrital de Nueva Esperanza', 'MDNE', 'Entidad gubernamental', 'Gestión pública', '040104',
            'Av. Los Incas 120', '054 442 019', 'mesadepartes', [
                ['Héctor Ramiro Condori Puma', 'Gerente de Desarrollo Económico Local', '959 214 773', true],
            ]],
        'andes' => ['2099900303', 'Gobierno Regional de Los Andes Centrales', 'GORE Andes Centrales', 'Entidad gubernamental', 'Gestión pública', '050101',
            'Jr. Callao 122', '066 312 540', 'tramite', [
                ['Patricia Elena Gutiérrez Ore', 'Gerente Regional de Planeamiento y Presupuesto', '966 118 402', true],
                ['Raúl Antonio Bendezú Llamocca', 'Subgerente de Programación de Inversiones', '966 245 019', false],
            ]],
        'aguafuturo' => ['2099900404', 'Asociación Civil Agua y Futuro', 'Agua y Futuro', 'ONG', 'Medio ambiente', '080101',
            'Calle Saphi 615', '084 225 391', 'contacto', [
                ['Sofía Valeria Ccahuana Huillca', 'Directora ejecutiva', '984 661 207', true],
            ]],
        'horizonte' => ['2099900505', 'Instituto de Educación Superior Tecnológico Público Horizonte', 'IESTP Horizonte', 'Institución educativa', 'Educación', '200101',
            'Av. Grau 1830', '073 309 874', 'direccion', [
                ['Manuel Jesús Seminario Vílchez', 'Director general', '969 803 144', true],
                ['Gladys Ruth Zapata Ipanaqué', 'Jefa de Unidad Académica', '969 410 552', false],
            ]],
    ];

    /** Completa el digito verificador de un RUC (modulo 11 de SUNAT). */
    public static function ruc(string $diez): string
    {
        $pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
        $suma = 0;
        foreach ($pesos as $i => $peso) {
            $suma += (int) $diez[$i] * $peso;
        }
        $verificador = 11 - ($suma % 11);
        $verificador = $verificador === 10 ? 0 : ($verificador === 11 ? 1 : $verificador);

        return $diez.$verificador;
    }

    public static function correo(string $usuario): string
    {
        return $usuario.'@'.self::DOMINIO;
    }

    /** Textos de entrega segun el titulo del entregable. */
    public static function textoEntrega(string $titulo): string
    {
        $t = mb_strtolower($titulo);

        return match (true) {
            str_contains($t, 'acta') => '<p>Adjunto el acta firmada por los participantes. Incluye los acuerdos y los responsables de cada uno.</p>',
            str_contains($t, 'plan') => '<p>Envío el plan para su revisión. Contiene objetivos, actividades, responsables y cronograma; las metas están alineadas con los indicadores del proyecto.</p>',
            str_contains($t, 'diagnóstico') => '<p>Adjunto el informe de diagnóstico con el análisis de la información levantada en campo y las fuentes secundarias revisadas.</p>',
            str_contains($t, 'diseño') => '<p>Comparto el documento de diseño con los requisitos, la arquitectura propuesta y los criterios de aceptación acordados con la entidad.</p>',
            str_contains($t, 'prueba') => '<p>Adjunto el informe de pruebas con los casos ejecutados, los resultados y las incidencias encontradas.</p>',
            str_contains($t, 'evidencia') => '<p>Adjunto el consolidado de evidencias (registros, fotografías y listas de asistencia) de las actividades realizadas.</p>',
            str_contains($t, 'final') => '<p>Envío el informe final con los resultados, las lecciones aprendidas y las recomendaciones para la entidad.</p>',
            default => '<p>Adjunto el documento para su revisión. Quedo atento a sus comentarios.</p>',
        };
    }

    /** Parrafos del PDF de ejemplo de un entregable. */
    public static function parrafosPdf(string $titulo, string $proyecto): array
    {
        return [
            "Este documento corresponde al entregable \"{$titulo}\" del proyecto {$proyecto}.",
            'Presenta los antecedentes, la metodología aplicada, los principales hallazgos y los siguientes pasos acordados con la entidad contraparte. '
            .'La información fue validada con los responsables de cada área y se encuentra respaldada por los registros de campo.',
            'Las cifras incluidas son ficticias y se usan solo para fines de capacitación y demostración del sistema.',
        ];
    }
}
