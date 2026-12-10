<?php

namespace App\Services\Demo;

use App\Models\Acta;
use App\Models\ActaAcuerdo;
use App\Models\ActaParticipante;
use App\Models\Catalogo;
use App\Models\CatalogoItem;
use App\Models\Conformidad;
use App\Models\Entregable;
use App\Models\Proyecto;
use App\Models\ProyectoFase;
use App\Models\Resultado;
use App\Models\Rol;
use App\Models\Rubrica;
use App\Models\TipoProyecto;
use App\Models\User;
use App\Services\Actividad;
use App\Services\Configuracion;
use App\Services\ModulosOpcionales;
use App\Services\RelacionLogica;
use Closure;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Siembra la demostracion de la EGGP pasando por la API (mismas reglas que la pantalla).
 *
 * Proyectos (fechas relativas a hoy):
 *  - P1 Investigacion-accion culminado, con constancias y publicado en el portal.
 *  - P2 Investigacion-accion avanzado (fase 4), entregable observado, linea base, reprogramacion,
 *    actas, visita de campo (si el modulo esta activo) y conformidad de la contraparte (si esta activo).
 *  - P3 Desarrollo tecnologico en su primera fase: entregable en revision y otro por vencer.
 *  - P4 Desarrollo tecnologico con entregables vencidos (uno observado).
 *  - P5 Desarrollo tecnologico con el entregable de la fase en revision y una consulta cerrada.
 *  - P6 Investigacion-accion en borrador.
 */
class SembradorDemo
{
    private ClienteApiDemo $api;

    private ArchivosDemo $archivos;

    /** @var array<string, User> */
    private array $u = [];

    /** @var array<string, string> username => perfil con el que trabaja */
    private array $perfil = [];

    /** @var array<string, array{id: int, contactos: int[], razon: string}> */
    private array $entidades = [];

    /** @var array<string, array{id: int, codigo: string, fases: array<int, int>}> */
    private array $proyectos = [];

    /** @var int[] ids de los criterios de la rubrica predeterminada */
    private array $criterios = [];

    private bool $contraparte = false;

    private bool $visitas = false;

    /** Filas para la tabla final: [usuario, nombre, perfil, correo]. */
    public array $usuariosDemo = [];

    public array $avisos = [];

    public function __construct(
        Kernel $kernel,
        private readonly string $password,
        private readonly bool $conContraparte,
        private readonly bool $conVisitas,
        private readonly ?Closure $log = null,
    ) {
        mt_srand(2026);
        $this->api = new ClienteApiDemo($kernel);
        $this->archivos = new ArchivosDemo();
    }

    public function cliente(): ClienteApiDemo
    {
        return $this->api;
    }

    public function ejecutar(): void
    {
        try {
            $this->criterios = Rubrica::where('es_predeterminada', true)->firstOrFail()->criterios()->orderBy('orden')->pluck('id')->all();

            $this->paso('Usuarios, entidades y módulos');
            $this->api->dia(-320, '08:30');
            $this->crearAdministrador();
            $this->institucion();
            $this->modulos();
            $this->crearUsuarios();
            $this->crearEntidades();
            $this->crearContraparte();

            $this->paso('Proyecto culminado (Investigación-acción)');
            $this->proyectoCulminado();
            $this->paso('Proyecto avanzado (Investigación-acción)');
            $this->proyectoAvanzado();
            $this->paso('Proyecto con entregables vencidos (Desarrollo tecnológico)');
            $this->proyectoVencido();
            $this->paso('Proyecto con entregable en revisión (Desarrollo tecnológico)');
            $this->proyectoEnRevision();
            $this->paso('Proyecto en su primera fase (Desarrollo tecnológico)');
            $this->proyectoTemprano();
            $this->paso('Proyecto en borrador');
            $this->proyectoBorrador();
        } finally {
            $this->api->restaurarReloj();
            $this->archivos->limpiar();
        }
    }

    // ------------------------------------------------------------------
    // Usuarios, entidades y configuracion
    // ------------------------------------------------------------------

    /** El primer administrador no lo puede crear nadie por la API (el superadmin no se toca): se crea con el modelo. */
    private function crearAdministrador(): void
    {
        [$username, $nombres, $apellidos, $dni, $celular] = DatosDemo::ADMINISTRADOR;
        $this->exigirLibre($username, DatosDemo::correo($username), $dni);
        $rol = Rol::where('slug', 'administrador')->firstOrFail();

        $admin = DB::transaction(function () use ($username, $nombres, $apellidos, $dni, $celular, $rol) {
            $admin = User::create([
                'tipo_documento' => 'DNI', 'numero_documento' => $dni, 'nombres' => $nombres, 'apellidos' => $apellidos,
                'email' => DatosDemo::correo($username), 'username' => $username, 'celular' => $celular,
                'password' => $this->password, 'es_superadmin' => false, 'estado' => 'activo',
                'debe_cambiar_password' => false, 'password_cambiado_at' => $this->api->ahoraReal,
            ]);
            RelacionLogica::sincronizar($admin->roles(), [$rol->id]);
            Actividad::registrar('usuarios', 'asignar_roles', 'Asignó perfiles al usuario "'.$admin->descripcionActividad().'" (datos de demostración)',
                $admin, null, ['roles' => [$rol->nombre_visible]]);

            return $admin;
        });

        $this->registrarUsuario($admin, 'administrador');
    }

    /** Nombre y sigla de la institucion, solo si siguen con los valores iniciales del sistema. */
    private function institucion(): void
    {
        $valores = [];
        if (Configuracion::crudo('institucion.nombre') === 'Institución') {
            $valores['institucion.nombre'] = 'Escuela de Gobernabilidad y Gestión Pública';
        }
        if (Configuracion::crudo('institucion.sigla') === 'SRP') {
            $valores['institucion.sigla'] = 'EGGP';
        }
        if (! $valores) {
            return;
        }
        [$antes, $despues] = Configuracion::guardar($valores, $this->u['rvillanueva']->id);
        Actividad::registrar('configuracion', 'editar', 'Configuró la institución de la demostración (EGGP)', null, $antes, $despues,
            $this->u['rvillanueva']->id, Rol::where('slug', 'administrador')->value('id'));
    }

    private function modulos(): void
    {
        $encender = array_filter(['contraparte' => $this->conContraparte, 'visitas' => $this->conVisitas]);
        if ($encender) {
            $this->api('rvillanueva', 'PUT', 'configuracion/modulos', ['modulos' => $encender]);
        }
        ModulosOpcionales::limpiar();
        $this->contraparte = ModulosOpcionales::activo('contraparte');
        $this->visitas = ModulosOpcionales::activo('visitas');
        if (! $this->contraparte) {
            $this->avisos[] = 'Módulo Contraparte apagado: no se creó la contraparte ni sus conformidades (use --con-contraparte).';
        }
        if (! $this->visitas) {
            $this->avisos[] = 'Módulo Visitas de campo apagado: no se creó la visita de campo (use --con-visitas).';
        }
    }

    private function crearUsuarios(): void
    {
        $roles = Rol::pluck('id', 'slug');
        foreach (DatosDemo::JEFES as $username => [$nombres, $apellidos, $dni, $celular, $area, $temas]) {
            $this->api->avanzar(10, 25);
            $r = $this->api('rvillanueva', 'POST', 'usuarios', [
                ...$this->datosPersona($username, $nombres, $apellidos, $dni, $celular),
                'roles' => [$roles['jefe']],
                'perfil_jefe' => ['area_id' => $this->item('areas', $area), 'temas' => array_map(fn ($t) => $this->item('temas', $t), $temas)],
            ]);
            $this->registrarUsuario($this->activarCuenta($r['usuario']['id']), 'jefe');
        }
        foreach (DatosDemo::CONSULTORES as $username => [$nombres, $apellidos, $dni, $celular, $tipoCentro, $centro, $especialidad, $area]) {
            $this->api->avanzar(10, 25);
            $r = $this->api('rvillanueva', 'POST', 'usuarios', [
                ...$this->datosPersona($username, $nombres, $apellidos, $dni, $celular),
                'roles' => [$roles['consultor']],
                'perfil_consultor' => [
                    'tipo_centro_id' => $this->item('tipos_centro_estudios', $tipoCentro), 'centro_estudios' => $centro,
                    'especialidad' => $especialidad, 'area_id' => $this->item('areas', $area),
                ],
            ]);
            $this->registrarUsuario($this->activarCuenta($r['usuario']['id']), 'consultor');
        }
    }

    private function datosPersona(string $username, string $nombres, string $apellidos, string $dni, string $celular): array
    {
        $this->exigirLibre($username, DatosDemo::correo($username), $dni);

        return [
            'tipo_documento' => 'DNI', 'numero_documento' => $dni, 'nombres' => $nombres, 'apellidos' => $apellidos,
            'email' => DatosDemo::correo($username), 'username' => $username, 'celular' => $celular,
            'estado' => 'activo', 'password' => $this->password,
        ];
    }

    /**
     * La API crea las cuentas con contrasena temporal: para la capacitacion se deja la
     * contrasena comun sin pedir cambio (vigente desde hoy, para que no venza).
     */
    private function activarCuenta(int $id): User
    {
        $usuario = User::findOrFail($id);
        $usuario->forceFill(['debe_cambiar_password' => false, 'password_cambiado_at' => $this->api->ahoraReal])->saveQuietly();

        return $usuario;
    }

    private function registrarUsuario(User $usuario, string $perfil): void
    {
        $this->u[$usuario->username] = $usuario;
        $this->perfil[$usuario->username] = $perfil;
        $this->usuariosDemo[] = [$usuario->username, $usuario->nombre_completo, etiqueta('rol.'.$perfil), $usuario->email];
    }

    private function exigirLibre(string $username, string $email, string $dni): void
    {
        $existe = User::withTrashed()->where(fn ($q) => $q->where('username', $username)->orWhere('email', $email)
            ->orWhere(fn ($w) => $w->where('tipo_documento', 'DNI')->where('numero_documento', $dni)))->first();
        if ($existe) {
            throw new RuntimeException("Ya existe un usuario con el usuario \"{$username}\", el correo {$email} o el DNI {$dni} (id {$existe->id}"
                .($existe->trashed() ? ', en la Papelera' : '').'). La demostración necesita una instalación sin esos usuarios.');
        }
    }

    private function crearEntidades(): void
    {
        foreach (DatosDemo::ENTIDADES as $clave => [$base, $razon, $comercial, $tipo, $sector, $distrito, $direccion, $telefono, $buzon, $contactos]) {
            $this->api->avanzar(15, 40);
            $dominio = $clave.'.'.DatosDemo::DOMINIO;
            $r = $this->api('rvillanueva', 'POST', 'entidades', [
                'ruc' => DatosDemo::ruc($base), 'razon_social' => $razon, 'nombre_comercial' => $comercial,
                'tipo_entidad_id' => $this->item('tipos_entidad', $tipo), 'sector_id' => $this->item('sectores', $sector),
                'direccion' => $direccion, 'distrito_id' => $distrito, 'telefono' => $telefono, 'email' => $buzon.'@'.$dominio,
                'observaciones' => 'Entidad ficticia para la demostración del sistema.', 'activo' => true,
                'contactos' => array_map(fn ($c) => [
                    'nombres' => $c[0], 'cargo' => $c[1], 'celular' => $c[2], 'es_principal' => $c[3],
                    'email' => $this->usuarioDe($c[0]).'@'.$dominio,
                ], $contactos),
            ]);
            // Los contactos en el orden en que se definieron.
            $ids = [];
            foreach ($contactos as $c) {
                $ids[] = collect($r['entidad']['contactos'])->firstWhere('nombres', $c[0])['id'];
            }
            $this->entidades[$clave] = ['id' => $r['entidad']['id'], 'contactos' => $ids, 'razon' => $razon];
        }
    }

    /** "Lucía Fernanda Soto Rivera" => "lsoto" */
    private function usuarioDe(string $nombre): string
    {
        $partes = preg_split('/\s+/', \Illuminate\Support\Str::ascii(mb_strtolower($nombre)));

        return $partes[0][0].($partes[count($partes) - 2] ?? $partes[1]);
    }

    /** Da acceso de contraparte al contacto principal de la Municipalidad Provincial de Rio Claro. */
    private function crearContraparte(): void
    {
        if (! $this->contraparte) {
            return;
        }
        [$username, $nombres, $apellidos, $dni, $celular] = DatosDemo::CONTRAPARTE;
        $this->exigirLibre($username, DatosDemo::correo($username), $dni);
        $contacto = $this->entidades['rioclaro']['contactos'][0];
        $this->api->avanzar(20, 40);
        $r = $this->api('rvillanueva', 'POST', "entidad-contactos/{$contacto}/acceso", [
            'tipo_documento' => 'DNI', 'numero_documento' => $dni, 'nombres' => $nombres, 'apellidos' => $apellidos,
            'email' => DatosDemo::correo($username), 'username' => $username, 'celular' => $celular,
        ]);
        // La API genera una contrasena temporal: se reemplaza por la comun de la demostracion.
        $usuario = User::findOrFail($r['usuario']['id']);
        $usuario->forceFill(['password' => $this->password, 'debe_cambiar_password' => false, 'password_cambiado_at' => $this->api->ahoraReal])->saveQuietly();
        $this->registrarUsuario($usuario, 'contraparte');
    }

    // ------------------------------------------------------------------
    // P1: Investigacion-accion culminado
    // ------------------------------------------------------------------

    private function proyectoCulminado(): void
    {
        $p = $this->crearProyecto('p1', [
            'tipo' => 'Investigación-acción', 'entidad' => 'aguafuturo', 'contacto' => 0,
            'titulo' => 'Gestión comunitaria del agua y saneamiento en comunidades rurales de la cuenca alta',
            'categoria' => 'Medio ambiente', 'area' => 'Ciencias Sociales', 'linea' => 'Gobernanza del agua y servicios básicos',
            'resumen' => 'Investigación-acción con las juntas administradoras de servicios de saneamiento (JASS) para mejorar la cloración, el mantenimiento y la gestión económica de los sistemas de agua rural.',
            'objetivo_general' => 'Fortalecer la gestión comunitaria de los sistemas de agua y saneamiento rural en diez comunidades de la cuenca alta.',
            'objetivos_especificos' => "1. Diagnosticar el estado de los sistemas y de las JASS.\n2. Diseñar con las comunidades un plan de mejora.\n3. Implementar la cloración y el mantenimiento preventivo.\n4. Evaluar los cambios en el acceso a agua segura.",
            'inicio' => -300, 'fin' => -25,
            'fases' => [[-300, -281], [-280, -221], [-220, -171], [-170, -71], [-70, -25]],
            'jefe' => 'msalas', 'cojefe' => null, 'consultores' => ['aquispe', 'jflores'],
            'creado' => -306, 'activado' => -300,
        ]);

        $this->api->dia(-299, '11:00');
        $this->acta('msalas', 'p1', -299, [
            'modalidad' => 'presencial', 'lugar' => 'Local comunal de la Asociación Civil Agua y Futuro',
            'agenda' => '<ol><li>Presentación del equipo y de la entidad.</li><li>Alcance del proyecto y cronograma.</li><li>Acuerdos de trabajo con las JASS.</li></ol>',
            'desarrollo' => '<p>Se presentó el proyecto a la directora ejecutiva y se revisó el cronograma. La entidad se comprometió a convocar a las diez JASS.</p>',
            'participantes' => ['msalas', 'aquispe', 'jflores', ['contacto', 0]],
            'acuerdos' => [
                ['La entidad convoca a las diez JASS al taller de inicio', null, 'Sofía Ccahuana (Agua y Futuro)', -290, true],
                ['Elaborar la ficha de diagnóstico de los sistemas de agua', 'aquispe', null, -285, true],
                ['Coordinar el permiso de ingreso a las comunidades', 'jflores', null, -288, true],
            ],
        ], true);

        $a = $this->cronograma('msalas', 'p1', -298, [
            [1, 'Taller de inicio con las JASS', -298, -285, 'aquispe'],
            [2, 'Inspección de los sistemas de agua de diez comunidades', -278, -230, 'jflores'],
            [2, 'Entrega del diagnóstico', -222, null, null],
            [3, 'Elaboración participativa del plan de mejora', -218, -175, 'aquispe'],
            [4, 'Instalación de cloradores y capacitación a operadores', -168, -80, 'jflores'],
            [5, 'Medición final de cloro residual', -68, -35, 'aquispe'],
        ]);
        $this->api->dia(-297, '16:00');
        $this->api('msalas', 'POST', "proyectos/{$p['id']}/linea-base");

        $i1 = $this->indicador('msalas', 'p1', 'JASS fortalecidas con plan operativo vigente', 'JASS', 2, 10, null, 'Actas de asamblea y plan operativo de cada JASS');
        $i2 = $this->indicador('msalas', 'p1', 'Familias con acceso a agua clorada', '%', 35, 80, 4, 'Registro de cloro residual en domicilios');

        $this->cerrarFase('p1', 1, -281, 'aquispe', 'msalas', 16);
        $this->medir('aquispe', $i1, -200, 4, 'Cuatro JASS aprobaron su plan operativo en asamblea.');
        $this->avance('jflores', $a[1], -232, 100);
        $this->cerrarFase('p1', 2, -221, 'aquispe', 'msalas', 17, 'Falta el cuadro comparativo del estado de los reservorios por comunidad. Agréguelo antes de completar el diagnóstico.');
        $this->avance('msalas', $a[2], -222, 100);
        $this->avance('aquispe', $a[3], -176, 100);
        $this->cerrarFase('p1', 3, -171, 'aquispe', 'msalas', 16);
        $this->medir('jflores', $i2, -150, 52, 'Primera medición tras instalar cloradores en cuatro sistemas.');
        $this->medir('aquispe', $i1, -120, 7, null);

        $this->acta('msalas', 'p1', -120, [
            'modalidad' => 'virtual', 'lugar' => 'Reunión por videollamada',
            'agenda' => '<ul><li>Avance de la instalación de cloradores.</li><li>Dificultades de abastecimiento de cloro.</li></ul>',
            'desarrollo' => '<p>Se informó que seis sistemas ya cuentan con clorador. Dos comunidades reportan falta de cloro por demoras del proveedor.</p>',
            'participantes' => ['msalas', 'aquispe', 'jflores', ['contacto', 0]],
            'acuerdos' => [
                ['Gestionar con la municipalidad la compra conjunta de cloro', null, 'Sofía Ccahuana (Agua y Futuro)', -100, true],
                ['Capacitar a los operadores de las dos comunidades faltantes', 'jflores', null, -95, true],
            ],
        ], true);

        $this->medir('jflores', $i2, -82, 74, 'Ocho de diez sistemas con cloro residual dentro del rango.');
        $this->avance('jflores', $a[4], -82, 100);
        $this->cerrarFase('p1', 4, -71, 'jflores', 'msalas', 18);
        $this->medir('aquispe', $i1, -40, 10, 'Las diez JASS cuentan con plan operativo.');
        $this->medir('aquispe', $i2, -36, 81, 'Medición final.');
        $this->avance('aquispe', $a[5], -34, 100);
        $this->resultado('msalas', 'p1', -38, 'Informe técnico', 'Guía de gestión comunitaria del agua para JASS', 'Guía práctica con los procedimientos de cloración, mantenimiento y cobro de cuotas validados con las diez JASS.', 5, true);
        $this->cerrarFase('p1', 5, -26, 'aquispe', 'msalas', 17);

        // Culminado: resultados, constancias y portal.
        $this->resultado('aquispe', 'p1', -22, 'Capacitación o transferencia', 'Taller de transferencia a operadores de diez JASS', 'Taller de dos días con 34 operadores sobre cloración y mantenimiento preventivo.', null, false);
        $this->api->dia(-18, '10:30');
        $this->api('rvillanueva', 'POST', "proyectos/{$p['id']}/constancias");
        $this->api('rvillanueva', 'POST', "proyectos/{$p['id']}/constancias/integrantes", []);
        $this->api->dia(-15, '12:00');
        $this->api('rvillanueva', 'PUT', "proyectos/{$p['id']}/publicacion", [
            'publicado' => true, 'visibilidad_publica' => array_keys(Proyecto::CAMPOS_PUBLICOS),
        ]);
    }

    // ------------------------------------------------------------------
    // P2: Investigacion-accion avanzado
    // ------------------------------------------------------------------

    private function proyectoAvanzado(): void
    {
        $p = $this->crearProyecto('p2', [
            'tipo' => 'Investigación-acción', 'entidad' => 'rioclaro', 'contacto' => 0,
            'titulo' => 'Gestión integral de residuos sólidos con participación vecinal en Río Claro',
            'categoria' => 'Gestión pública', 'area' => 'Ciencias Sociales', 'linea' => 'Gestión municipal y servicios públicos',
            'resumen' => 'Investigación-acción con la municipalidad y las juntas vecinales para implementar la segregación en la fuente y reducir los puntos críticos de acumulación de residuos.',
            'objetivo_general' => 'Mejorar la gestión de los residuos sólidos domiciliarios en cuatro sectores de Río Claro con participación de los vecinos.',
            'objetivos_especificos' => "1. Caracterizar la generación y composición de residuos.\n2. Diseñar con las juntas vecinales el plan de segregación.\n3. Implementar campañas y puntos limpios.\n4. Evaluar el cambio en la segregación.",
            'inicio' => -210, 'fin' => 90,
            'fases' => [[-210, -191], [-190, -136], [-135, -81], [-80, 35], [36, 90]],
            'jefe' => 'lparedes', 'cojefe' => 'rcardenas', 'consultores' => ['phuaman', 'dcastillo'],
            'creado' => -215, 'activado' => -210,
            'documentos' => [
                ['Convenio de cooperación con la Municipalidad Provincial de Río Claro', 'Convenio', 'publico', 'Convenio marco firmado por ambas instituciones.'],
                ['Padrón de viviendas de los sectores 1 al 4', 'Anexo', 'confidencial', 'Contiene datos personales: acceso restringido.'],
            ],
        ]);

        $this->api->dia(-208, '10:00');
        $acta1 = $this->acta('lparedes', 'p2', -208, [
            'modalidad' => 'presencial', 'lugar' => 'Sala de regidores, Municipalidad Provincial de Río Claro',
            'agenda' => '<ol><li>Presentación del proyecto.</li><li>Sectores priorizados.</li><li>Compromisos de la municipalidad.</li></ol>',
            'desarrollo' => '<p>Se priorizaron cuatro sectores con mayor número de puntos críticos. La municipalidad facilitará el padrón de viviendas y el apoyo de sus serenos.</p>',
            'participantes' => ['lparedes', 'rcardenas', 'phuaman', 'dcastillo', ['contacto', 0], ['contacto', 1]],
            'acuerdos' => [
                ['Entregar el padrón de viviendas de los sectores priorizados', null, 'Lucía Soto (municipalidad)', -200, true],
                ['Programar los talleres con las juntas vecinales', 'phuaman', null, -185, true],
                ['Compartir la ordenanza municipal de residuos sólidos', null, 'Carlos Mendoza (municipalidad)', -195, true],
            ],
        ]);
        $this->api->dia(-207, '15:00');
        $this->api('rvillanueva', 'POST', "proyectos/{$p['id']}/documentos", [
            'nombre' => 'Términos de referencia del estudio de caracterización', 'tipo_documento_id' => $this->item('tipos_documento', 'Términos de referencia'),
            'nivel' => 'interno', 'descripcion' => 'Alcance acordado con la Subgerencia de Gestión Ambiental.',
        ], ['archivo' => $this->pdf('Términos de referencia', 'p2')]);

        $a = $this->cronograma('lparedes', 'p2', -206, [
            [1, 'Reunión de arranque y plan de trabajo', -210, -195, 'phuaman'],
            [2, 'Caracterización de residuos en 120 viviendas', -188, -150, 'dcastillo'],
            [2, 'Entrega del diagnóstico a la municipalidad', -137, null, null],
            [3, 'Diseño participativo del plan de segregación', -133, -90, 'phuaman'],
            [4, 'Campañas casa por casa en cuatro sectores', -78, -20, 'phuaman'],
            [4, 'Implementación de puntos limpios', -60, 20, 'dcastillo'],
            [5, 'Evaluación final de la segregación', 40, 80, 'dcastillo'],
        ]);
        $this->api->dia(-205, '17:30');
        $this->api('lparedes', 'POST', "proyectos/{$p['id']}/linea-base");

        $i1 = $this->indicador('lparedes', 'p2', 'Hogares que segregan residuos en la fuente', '%', 8, 40, null, 'Encuesta y verificación en campo');
        $i2 = $this->indicador('lparedes', 'p2', 'Puntos críticos de acumulación identificados', 'puntos', 0, 25, 2, 'Mapa de puntos críticos georreferenciado');
        $i3 = $this->indicador('lparedes', 'p2', 'Vecinos capacitados en segregación', 'personas', 0, 600, 4, 'Listas de asistencia a talleres');

        $this->avance('phuaman', $a[0], -193, 100);
        $this->cerrarFase('p2', 1, -191, 'phuaman', 'lparedes', 16);
        $this->lecturaYCumplimiento('lparedes', $acta1, -190);
        $this->medir('dcastillo', $i2, -145, 23, 'Recorrido de los cuatro sectores con los serenos.');
        $this->medir('dcastillo', $i1, -150, 11, 'Línea de partida de la encuesta.');
        $this->avance('dcastillo', $a[1], -150, 100);
        $this->cerrarFase('p2', 2, -136, 'dcastillo', 'lparedes', 17, 'El informe no precisa el tamaño de la muestra por sector ni el periodo de pesaje. Complételo y vuelva a entregarlo.');
        $this->resultado('lparedes', 'p2', -134, 'Informe técnico', 'Diagnóstico de la generación y composición de residuos sólidos domiciliarios',
            'Estudio de caracterización en 120 viviendas: generación per cápita, composición y puntos críticos.', 2, true);

        // Con contraparte: entregable de la fase 3 con conformidad de la municipalidad.
        if ($this->contraparte) {
            $this->api->dia(-125, '09:30');
            $r = $this->api('lparedes', 'POST', "proyectos/{$p['id']}/entregables", [
                'titulo' => 'Validación del plan de segregación con la municipalidad', 'proyecto_fase_id' => $p['fases'][3],
                'tipo_entregable_id' => $this->item('tipos_entregable', 'Acta'),
                'instrucciones' => '<p>Adjunte el acta de la reunión en la que la municipalidad revisa el plan de segregación.</p>',
                'fecha_limite' => $this->api->fecha(-90), 'obligatorio' => true, 'requiere_conformidad' => true, 'calificable' => false,
                'asignados' => [$this->u['phuaman']->id],
            ]);
            $validacion = $r['entregable']['id'];
            $this->entregar('phuaman', $validacion, -100);
            $this->api->dia(-96, '11:00');
            $this->api('lparedes', 'POST', "entregables/{$validacion}/completar", ['comentario' => 'Validado. Se pide la conformidad de la municipalidad.']);
            $this->api->dia(-95, '09:00');
            $this->api('lparedes', 'POST', "proyectos/{$p['id']}/conformidades", ['tipo' => 'entregable', 'id' => $validacion, 'mensaje' => 'Por favor revise el acta de validación del plan de segregación.']);
            $this->api->dia(-93, '16:20');
            $c = Conformidad::where('conformable_type', Entregable::class)->where('conformable_id', $validacion)->latest('id')->firstOrFail();
            $this->api('cmendoza', 'POST', "conformidades/{$c->id}/responder", ['estado' => 'otorgada', 'comentario' => 'Conforme. El plan recoge lo acordado con la gerencia.']);
        }

        $this->medir('phuaman', $i1, -100, 19, null);
        $this->acta('lparedes', 'p2', -100, [
            'modalidad' => 'virtual', 'lugar' => 'Videollamada',
            'agenda' => '<ul><li>Resultados del diagnóstico.</li><li>Rutas de recolección.</li></ul>',
            'desarrollo' => '<p>La municipalidad revisará las rutas de recolección para atender los puntos críticos identificados.</p>',
            'participantes' => ['lparedes', 'phuaman', 'dcastillo', ['contacto', 1]],
            'acuerdos' => [
                ['Ajustar las rutas de recolección en los sectores 2 y 3', 'dcastillo', null, -60, false, true, 4],
                ['Presentar los avances del proyecto al concejo municipal', 'lparedes', null, -20, false],
            ],
        ]);
        $this->avance('phuaman', $a[3], -91, 100);
        $this->cerrarFase('p2', 3, -81, 'phuaman', 'lparedes', 17);

        // Fase 4 en curso.
        $this->medir('phuaman', $i3, -60, 180, 'Talleres en los sectores 1 y 2.');
        $this->avance('phuaman', $a[4], -45, 60);
        $this->api->dia(-40, '10:15');
        $this->api('phuaman', 'POST', "actividades/{$a[4]}/reprogramaciones", [
            'fecha_inicio' => $this->api->fecha(-78), 'fecha_fin' => $this->api->fecha(10),
            'motivo' => 'Las lluvias de temporada suspendieron dos semanas de campañas en los sectores 3 y 4.',
        ]);
        $this->api->dia(-38, '09:40');
        $repro = \App\Models\CronogramaReprogramacion::where('actividad_id', $a[4])->where('estado', 'pendiente')->value('id')
            ?? throw new RuntimeException('No se encontró la reprogramación pedida.');
        $this->api('lparedes', 'POST', "reprogramaciones/{$repro}/resolver", ['estado' => 'aprobada', 'respuesta' => 'Aprobada: se mantiene la meta de vecinos capacitados.']);
        $this->avance('dcastillo', $a[5], -35, 45);

        if ($this->visitas) {
            $visita = $this->acta('lparedes', 'p2', -30, [
                'tipo' => 'visita', 'tipo_visita' => 'programada', 'hora_inicio' => '08:30', 'hora_fin' => '12:00',
                'lugar' => 'Sector 3, asentamiento humano Las Lomas',
                'agenda' => '<ul><li>Verificar el uso de los puntos limpios.</li><li>Entrevistar a vecinos del sector.</li></ul>',
                'desarrollo' => '<p>Se verificaron tres puntos limpios: dos operan bien y uno presenta mezcla de residuos. Los vecinos piden más contenedores para plásticos.</p>',
                'participantes' => ['lparedes', 'phuaman', ['contacto', 1]],
                'acuerdos' => [['Instalar dos contenedores adicionales para plásticos', null, 'Lucía Soto (municipalidad)', 5, false]],
            ]);
            $this->api->avanzar(30, 60);
            $this->api('lparedes', 'POST', "actas/{$visita}/fotos", [], ['fotos' => [
                $this->archivos->foto('Punto limpio sector 3', 'Punto limpio - Sector 3, Las Lomas'),
                $this->archivos->foto('Taller con vecinos', 'Charla con vecinos del sector 3', [25, 90, 160]),
            ]]);
        }
        $this->medir('phuaman', $i3, -25, 340, 'Talleres en los sectores 3 y 4.');
        $this->medir('dcastillo', $i1, -30, 29, 'Encuesta de seguimiento.');

        [$informeParcial, $evidencias] = $this->entregablesFase('p2', 4);
        $this->entregar('phuaman', $informeParcial['id'], -20);
        $this->api->dia(-15, '10:00');
        $obs = $this->api('lparedes', 'POST', "entregables/{$informeParcial['id']}/mensajes", [
            'contenido' => '<p>El informe describe bien las campañas, pero faltan los resultados por sector y el número de viviendas visitadas. Agregue también las fotos de los puntos limpios.</p>',
            'accion' => 'observar',
        ]);
        $this->api->dia(-14, '18:05');
        $this->api('phuaman', 'POST', "entregables/{$informeParcial['id']}/mensajes", [
            'contenido' => '<p>Entendido. ¿Las fotos van como anexo del informe o como un archivo aparte?</p>', 'parent_id' => $obs['mensaje_id'],
        ]);
        $this->api->dia(-13, '08:50');
        $this->api('lparedes', 'POST', "entregables/{$informeParcial['id']}/mensajes", [
            'contenido' => '<p>Como anexo del informe, en un solo PDF. Gracias.</p>', 'parent_id' => $obs['mensaje_id'],
        ]);
        $this->api->dia(-12, '11:00');
        $this->api('lparedes', 'POST', "proyectos/{$p['id']}/entregables", [
            'titulo' => 'Registro de campañas de sensibilización', 'proyecto_fase_id' => $p['fases'][4],
            'tipo_entregable_id' => $this->item('tipos_entregable', 'Evidencia'),
            'instrucciones' => '<p>Suba las listas de asistencia y el registro fotográfico de las campañas casa por casa.</p>',
            'fecha_limite' => $this->api->fecha(3), 'obligatorio' => true, 'calificable' => true,
            'asignados' => [$this->u['phuaman']->id, $this->u['dcastillo']->id],
        ]);
        $this->api->dia(-10, '17:30');
        $this->api('dcastillo', 'POST', "entregables/{$evidencias['id']}/mensajes", [
            'contenido' => '<p>Voy subiendo las evidencias de los puntos limpios de los sectores 1 y 2; las de los sectores 3 y 4 las entrego la próxima semana.</p>',
        ], ['adjuntos' => [$this->pdf('Evidencias sectores 1 y 2', 'p2')]]);

        if ($this->contraparte) {
            $this->resultado('lparedes', 'p2', -8, 'Base de datos', 'Mapa georreferenciado de puntos críticos de residuos', 'Capa con los 23 puntos críticos y su estado de atención.', 4, false, true);
            $this->api->avanzar(20, 40);
            $resultado = Resultado::where('proyecto_id', $p['id'])->where('requiere_conformidad', true)->latest('id')->value('id');
            $this->api('lparedes', 'POST', "proyectos/{$p['id']}/conformidades", ['tipo' => 'resultado', 'id' => $resultado, 'mensaje' => 'Revise el mapa de puntos críticos antes de publicarlo.']);
        }
    }

    // ------------------------------------------------------------------
    // P4: Desarrollo tecnologico con entregables vencidos
    // ------------------------------------------------------------------

    private function proyectoVencido(): void
    {
        $p = $this->crearProyecto('p4', [
            'tipo' => 'Desarrollo tecnológico', 'entidad' => 'esperanza', 'contacto' => 0,
            'titulo' => 'Sistema de alerta temprana de heladas para productores alpaqueros de Nueva Esperanza',
            'categoria' => 'Agroindustria', 'area' => 'Ingeniería y Tecnología', 'linea' => 'Tecnologías para la adaptación al cambio climático',
            'resumen' => 'Desarrollo de estaciones meteorológicas de bajo costo y de un servicio de alertas por mensaje de texto para anticipar heladas y proteger a las crías de alpaca.',
            'objetivo_general' => 'Reducir las pérdidas por heladas en los rebaños de alpacas mediante alertas tempranas.',
            'objetivos_especificos' => "1. Diseñar estaciones meteorológicas de bajo costo.\n2. Desarrollar el servicio de alertas por SMS.\n3. Validar el sistema con 350 productores.",
            'inicio' => -150, 'fin' => 150,
            'fases' => [[-150, -126], [-125, -71], [-70, -8], [-7, 60], [61, 110], [111, 150]],
            'jefe' => 'msalas', 'cojefe' => null, 'consultores' => ['jflores', 'aquispe'],
            'creado' => -155, 'activado' => -150,
        ]);

        $this->acta('msalas', 'p4', -149, [
            'modalidad' => 'mixta', 'lugar' => 'Municipalidad Distrital de Nueva Esperanza y videollamada',
            'agenda' => '<ol><li>Necesidades de los productores.</li><li>Ubicación de las estaciones.</li></ol>',
            'desarrollo' => '<p>Se acordó ubicar seis estaciones en las zonas de pastoreo de mayor altitud.</p>',
            'participantes' => ['msalas', 'jflores', 'aquispe', ['contacto', 0]],
            'acuerdos' => [
                ['Identificar los terrenos para las seis estaciones', null, 'Héctor Condori (municipalidad)', -130, true],
                ['Elaborar el padrón de productores interesados', 'aquispe', null, -120, false],
            ],
        ], true);
        $a = $this->cronograma('msalas', 'p4', -148, [
            [1, 'Levantamiento de requerimientos con productores', -150, -130, 'aquispe'],
            [2, 'Diseño de la arquitectura del sistema', -124, -80, 'jflores'],
            [3, 'Ensamblaje de las estaciones meteorológicas', -69, -20, 'jflores'],
            [3, 'Integración con el servicio de mensajes de texto', -40, -10, 'aquispe'],
            [3, 'Prototipo operativo', -9, null, null],
        ]);
        $this->api->dia(-147, '16:00');
        $this->api('msalas', 'POST', "proyectos/{$p['id']}/linea-base");
        $i1 = $this->indicador('msalas', 'p4', 'Estaciones meteorológicas instaladas', 'estaciones', 0, 6, null, 'Acta de instalación y fotografías');
        $i2 = $this->indicador('msalas', 'p4', 'Productores inscritos en las alertas', 'productores', 0, 350, null, 'Registro del servicio de mensajes');

        $this->avance('aquispe', $a[0], -131, 100);
        $this->cerrarFase('p4', 1, -126, 'aquispe', 'msalas', 15);
        $this->avance('jflores', $a[1], -82, 100);
        $this->cerrarFase('p4', 2, -71, 'jflores', 'msalas', 16, 'Precise el consumo eléctrico de cada estación y la autonomía esperada con el panel solar.');

        $this->medir('jflores', $i1, -60, 1, 'Primera estación instalada en la zona alta.');
        $this->medir('aquispe', $i2, -40, 85, null);
        $this->avance('jflores', $a[2], -35, 40);
        [$informe, $prototipo] = $this->entregablesFase('p4', 3);
        $this->entregar('jflores', $informe['id'], -30);
        $this->api->dia(-25, '09:20');
        $this->api('msalas', 'POST', "entregables/{$informe['id']}/mensajes", [
            'contenido' => '<p>Faltan las pruebas de autonomía de la batería a temperaturas bajo cero y el esquema de conexión de los sensores. Por favor complete esas secciones.</p>',
            'accion' => 'observar',
        ]);
        $this->medir('jflores', $i1, -20, 2, 'Segunda estación instalada; las demás esperan los sensores importados.');
        $this->avance('aquispe', $a[3], -15, 30);
        $this->api->dia(-12, '19:10');
        $msg = $this->api('aquispe', 'POST', "entregables/{$prototipo['id']}/mensajes", [
            'contenido' => '<p>Los sensores de humedad llegaron incompletos y el proveedor los repondrá en dos semanas. ¿Podemos entregar el prototipo con dos estaciones operativas?</p>',
        ]);
        $this->api->dia(-11, '08:30');
        $this->api('msalas', 'POST', "entregables/{$prototipo['id']}/mensajes", [
            'contenido' => '<p>Sí, pero documente la falta de sensores y la nueva fecha estimada. Pediré la ampliación del plazo de la fase.</p>', 'parent_id' => $msg['mensaje_id'],
        ]);
    }

    // ------------------------------------------------------------------
    // P5: Desarrollo tecnologico con entregable en revision
    // ------------------------------------------------------------------

    private function proyectoEnRevision(): void
    {
        $p = $this->crearProyecto('p5', [
            'tipo' => 'Desarrollo tecnológico', 'entidad' => 'horizonte', 'contacto' => 1,
            'titulo' => 'Repositorio digital y analítica de la deserción estudiantil en el IESTP Horizonte',
            'categoria' => 'Educación', 'area' => 'Educación', 'linea' => 'Analítica educativa',
            'resumen' => 'Desarrollo de un repositorio de datos académicos y de un tablero de alertas para identificar a tiempo a los estudiantes en riesgo de abandonar sus estudios.',
            'objetivo_general' => 'Reducir la deserción estudiantil mediante alertas tempranas basadas en datos académicos.',
            'objetivos_especificos' => "1. Integrar los registros de matrícula y notas.\n2. Desarrollar el tablero de alertas.\n3. Validar el modelo con los tutores.",
            'inicio' => -100, 'fin' => 200,
            'fases' => [[-100, -81], [-80, 10], [11, 70], [71, 130], [131, 170], [171, 200]],
            'jefe' => 'lparedes', 'cojefe' => 'msalas', 'consultores' => ['dcastillo', 'krojas'],
            'creado' => -105, 'activado' => -100, 'sin_declarar' => ['msalas'],
        ]);

        $this->acta('lparedes', 'p5', -98, [
            'modalidad' => 'presencial', 'lugar' => 'Dirección general del IESTP Horizonte',
            'agenda' => '<ol><li>Fuentes de datos disponibles.</li><li>Confidencialidad de la información de estudiantes.</li></ol>',
            'desarrollo' => '<p>El instituto entregará los registros anonimizados. Se firmó el acuerdo de confidencialidad.</p>',
            'participantes' => ['lparedes', 'dcastillo', 'krojas', ['contacto', 0], ['contacto', 1]],
            'acuerdos' => [
                ['Entregar los registros de matrícula 2019-2025 anonimizados', null, 'Gladys Zapata (IESTP)', -85, true],
                ['Proponer el diccionario de datos del repositorio', 'dcastillo', null, -80, true],
            ],
        ], true);
        $this->cronograma('lparedes', 'p5', -97, [
            [1, 'Inventario de fuentes de datos académicos', -100, -85, 'dcastillo'],
            [2, 'Diseño del modelo de datos y del tablero', -78, 5, 'krojas'],
            [3, 'Desarrollo del repositorio', 12, 65, 'dcastillo'],
            [4, 'Validación con tutores', 72, 125, 'krojas'],
        ]);
        $i1 = $this->indicador('lparedes', 'p5', 'Registros de matrícula depurados', 'registros', 0, 12000, null, 'Reporte del proceso de depuración');

        $this->cerrarFase('p5', 1, -81, 'dcastillo', 'lparedes', 16);
        $this->medir('dcastillo', $i1, -60, 4000, null);

        $this->api->dia(-50, '15:00');
        $consulta = $this->api('dcastillo', 'POST', "proyectos/{$p['id']}/consultas", [
            'titulo' => 'Acceso a los registros de matrícula 2019-2025',
            'contenido' => '<p>El archivo de 2021 llegó sin el código de programa de estudios. ¿Lo solicito directamente a la Unidad Académica?</p>',
        ])['entregable']['id'];
        $this->api->dia(-49, '09:10');
        $this->api('lparedes', 'POST', "entregables/{$consulta}/mensajes", ['contenido' => '<p>Sí, escriba a la jefa de la Unidad Académica con copia a mí.</p>']);
        $this->api->dia(-45, '12:00');
        $this->api('dcastillo', 'POST', "entregables/{$consulta}/mensajes", ['contenido' => '<p>Ya recibimos el archivo completo. Cierro la consulta.</p>']);
        $this->api('dcastillo', 'POST', "entregables/{$consulta}/completar");

        $this->api->dia(-40, '10:00');
        $extra = $this->api('lparedes', 'POST', "proyectos/{$p['id']}/entregables", [
            'titulo' => 'Presentación de avances a la dirección académica', 'proyecto_fase_id' => $p['fases'][2],
            'tipo_entregable_id' => $this->item('tipos_entregable', 'Presentación'),
            'instrucciones' => '<p>Presentación breve (diez diapositivas) con el modelo de datos y el prototipo del tablero.</p>',
            'fecha_limite' => $this->api->fecha(-28), 'obligatorio' => false, 'calificable' => true,
            'asignados' => [$this->u['krojas']->id],
        ])['entregable']['id'];
        $this->entregar('krojas', $extra, -30);
        $this->api->dia(-28, '16:00');
        $this->api('lparedes', 'POST', "entregables/{$extra}/completar", ['notas' => $this->notas(17), 'comentario' => 'Muy clara la propuesta del tablero.']);

        $this->medir('dcastillo', $i1, -10, 9100, 'Depuración de 2019 a 2024 terminada.');
        [$diseno] = $this->entregablesFase('p5', 2);
        $this->api->dia(-10, '18:40');
        $borrador = $this->api('dcastillo', 'POST', "entregables/{$diseno['id']}/mensajes", [
            'contenido' => '<p>Comparto un avance del documento de diseño para recibir comentarios antes de la entrega formal.</p>',
        ], ['adjuntos' => [$this->pdf('Documento de diseño (avance)', 'p5')]]);
        $this->api->dia(-9, '09:30');
        $this->api('lparedes', 'POST', "entregables/{$diseno['id']}/mensajes", [
            'contenido' => '<p>Buen avance. Agregue los criterios de riesgo acordados con los tutores y el flujo de atención de cada alerta.</p>', 'parent_id' => $borrador['mensaje_id'],
        ]);
        $this->entregar('dcastillo', $diseno['id'], -3);
    }

    // ------------------------------------------------------------------
    // P3: Desarrollo tecnologico en su primera fase
    // ------------------------------------------------------------------

    private function proyectoTemprano(): void
    {
        $p = $this->crearProyecto('p3', [
            'tipo' => 'Desarrollo tecnológico', 'entidad' => 'andes', 'contacto' => 1,
            'titulo' => 'Plataforma web de trazabilidad de expedientes de inversión pública regional',
            'categoria' => 'Gestión pública', 'area' => 'Ingeniería y Tecnología', 'linea' => 'Gobierno digital',
            'resumen' => 'Desarrollo de una plataforma para seguir en línea el estado de los expedientes técnicos de inversión pública, desde su formulación hasta su aprobación.',
            'objetivo_general' => 'Reducir los tiempos de revisión de expedientes técnicos con información en línea para las áreas involucradas.',
            'objetivos_especificos' => "1. Mapear el flujo actual de los expedientes.\n2. Diseñar y desarrollar la plataforma.\n3. Validarla con tres unidades ejecutoras.",
            'inicio' => -20, 'fin' => 260,
            'fases' => [[-20, 4], [5, 60], [61, 130], [131, 190], [191, 230], [231, 260]],
            'jefe' => 'rcardenas', 'cojefe' => null, 'consultores' => ['krojas', 'mticona'],
            'creado' => -25, 'activado' => -20,
        ]);

        $this->acta('rcardenas', 'p3', -18, [
            'modalidad' => 'presencial', 'lugar' => 'Gerencia Regional de Planeamiento y Presupuesto',
            'agenda' => '<ol><li>Presentación del equipo.</li><li>Flujo actual de los expedientes.</li></ol>',
            'desarrollo' => '<p>La gerencia designó a la Subgerencia de Programación de Inversiones como área usuaria principal.</p>',
            'participantes' => ['rcardenas', 'krojas', 'mticona', ['contacto', 0], ['contacto', 1]],
            'acuerdos' => [
                ['Enviar los formatos actuales de seguimiento de expedientes', null, 'Raúl Bendezú (GORE)', -12, true],
                ['Programar entrevistas con tres unidades ejecutoras', 'mticona', null, 2, false],
            ],
        ]);
        $this->cronograma('rcardenas', 'p3', -17, [
            [1, 'Entrevistas con las unidades ejecutoras', -16, 0, 'mticona'],
            [1, 'Plan de trabajo aprobado', 4, null, null],
            [2, 'Prototipo de pantallas', 6, 50, 'krojas'],
            [3, 'Desarrollo de los módulos de registro y seguimiento', 62, 125, 'krojas'],
            [4, 'Pruebas con usuarios del gobierno regional', 132, 185, 'mticona'],
        ]);
        $this->api->dia(-16, '17:00');
        $this->api('rcardenas', 'POST', "proyectos/{$p['id']}/linea-base");
        $this->indicador('rcardenas', 'p3', 'Expedientes registrados en la plataforma', 'expedientes', 0, 500, null, 'Reporte de la plataforma');

        $this->api->dia(-8, '11:45');
        $consulta = $this->api('mticona', 'POST', "proyectos/{$p['id']}/consultas", [
            'titulo' => 'Formato de las fichas de expedientes',
            'contenido' => '<p>Las unidades ejecutoras usan formatos distintos. ¿Unificamos en uno solo para el levantamiento?</p>',
        ])['entregable']['id'];
        $this->api->dia(-7, '08:40');
        $this->api('rcardenas', 'POST', "entregables/{$consulta}/mensajes", ['contenido' => '<p>Sí, usen el formato de la subgerencia y anoten las diferencias en una columna aparte.</p>']);

        [$actaInicio, $plan] = $this->entregablesFase('p3', 1);
        $this->api->dia(-6, '17:20');
        $this->api('krojas', 'POST', "entregables/{$plan['id']}/mensajes", [
            'contenido' => '<p>Estoy terminando el plan de trabajo; adjunto el cronograma preliminar.</p>',
        ], ['adjuntos' => [$this->pdf('Cronograma preliminar', 'p3')]]);
        $this->entregar('mticona', $actaInicio['id'], -4);
    }

    // ------------------------------------------------------------------
    // P6: borrador
    // ------------------------------------------------------------------

    private function proyectoBorrador(): void
    {
        $this->api->dia(-6, '15:30');
        $this->api('rvillanueva', 'POST', 'proyectos', [
            'accion' => 'borrador',
            'tipo_proyecto_id' => TipoProyecto::where('nombre', 'Investigación-acción')->value('id'),
            'entidad_id' => $this->entidades['andes']['id'],
            'contacto_principal_id' => $this->entidades['andes']['contactos'][0],
            'titulo' => 'Presupuesto participativo con enfoque de género en distritos de Los Andes Centrales',
            'categoria_id' => $this->item('categorias_proyecto', 'Gestión pública'),
            'area_id' => $this->item('areas', 'Ciencias Sociales'),
            'resumen' => 'Propuesta en elaboración: acompañar a cinco distritos para incorporar el enfoque de género en sus procesos de presupuesto participativo.',
            'fecha_inicio' => $this->api->fecha(20), 'fecha_fin' => $this->api->fecha(240),
            'equipo' => ['jefe_principal_id' => $this->u['rcardenas']->id, 'co_jefe_id' => null, 'consultores' => []],
        ]);
    }

    // ------------------------------------------------------------------
    // Ayudas del flujo
    // ------------------------------------------------------------------

    /** Crea el proyecto como borrador, sube los documentos obligatorios y lo activa (compuerta F8 activa). */
    private function crearProyecto(string $clave, array $d): array
    {
        $entidad = $this->entidades[$d['entidad']];
        $datos = [
            'tipo_proyecto_id' => TipoProyecto::where('nombre', $d['tipo'])->value('id'),
            'entidad_id' => $entidad['id'],
            'contacto_principal_id' => $entidad['contactos'][$d['contacto']],
            'titulo' => $d['titulo'],
            'categoria_id' => $this->item('categorias_proyecto', $d['categoria']),
            'area_id' => $this->item('areas', $d['area']),
            'linea_investigacion' => $d['linea'],
            'fecha_inicio' => $this->api->fecha($d['inicio']),
            'fecha_fin' => $this->api->fecha($d['fin']),
            'resumen' => $d['resumen'],
            'descripcion' => '<p>'.e($d['resumen']).'</p><p>El proyecto se ejecuta con la '.e($entidad['razon']).' como entidad contraparte.</p>',
            'objetivo_general' => $d['objetivo_general'],
            'objetivos_especificos' => $d['objetivos_especificos'],
            'fases' => array_map(fn ($f, $i) => ['orden' => $i + 1, 'fecha_inicio' => $this->api->fecha($f[0]), 'fecha_fin' => $this->api->fecha($f[1])],
                $d['fases'], array_keys($d['fases'])),
            'equipo' => [
                'jefe_principal_id' => $this->u[$d['jefe']]->id,
                'co_jefe_id' => $d['cojefe'] ? $this->u[$d['cojefe']]->id : null,
                'consultores' => array_map(fn ($c, $i) => ['user_id' => $this->u[$c]->id, 'principal' => $i === 0], $d['consultores'], array_keys($d['consultores'])),
            ],
        ];

        $this->api->dia($d['creado'], '10:00');
        $r = $this->api('rvillanueva', 'POST', 'proyectos', ['accion' => 'borrador', ...$datos]);
        $id = $r['proyecto']['id'];
        $codigo = $r['proyecto']['codigo'];
        $this->proyectos[$clave] = ['id' => $id, 'codigo' => $codigo, 'fases' => []];

        // Documentos obligatorios para pasar a "En ejecucion".
        $this->api->dia($d['creado'] + 1, '11:00');
        foreach (['confidencialidad' => 'Acuerdo de confidencialidad', 'propiedad_intelectual' => 'Acta de propiedad intelectual'] as $tipo => $nombre) {
            $this->api('rvillanueva', 'POST', "proyectos/{$id}/documentos", ['obligatorio_tipo' => $tipo, 'nivel' => 'interno'],
                ['archivo' => $this->pdf($nombre, $clave)]);
        }
        foreach ($d['documentos'] ?? [] as [$nombre, $tipo, $nivel, $descripcion]) {
            $this->api('rvillanueva', 'POST', "proyectos/{$id}/documentos", [
                'nombre' => $nombre, 'tipo_documento_id' => $this->item('tipos_documento', $tipo), 'nivel' => $nivel, 'descripcion' => $descripcion,
            ], ['archivo' => $this->pdf($nombre, $clave)]);
        }

        $this->api->dia($d['activado'], '08:45');
        $this->api('rvillanueva', 'PUT', "proyectos/{$id}", ['accion' => 'activar', ...$datos]);
        $this->proyectos[$clave]['fases'] = ProyectoFase::where('proyecto_id', $id)->pluck('id', 'orden')->all();

        // Los jefes declaran que no tienen conflicto de interes (salvo los indicados).
        $this->api->dia($d['activado'] + 1, '09:15');
        foreach (array_filter([$d['jefe'], $d['cojefe']]) as $jefe) {
            if (! in_array($jefe, $d['sin_declarar'] ?? [], true)) {
                $this->api($jefe, 'POST', "proyectos/{$id}/conflicto", ['tiene_conflicto' => false]);
            }
        }

        return $this->proyectos[$clave];
    }

    /**
     * Recorre una fase hasta aprobarla: el consultor entrega cada entregable pendiente,
     * el jefe lo observa (opcional, el primero) y lo completa con la rubrica, el consultor
     * presenta el informe de hito y el jefe principal aprueba la fase.
     */
    private function cerrarFase(string $clave, int $orden, int $fin, string $consultor, string $jefe, int $nota, ?string $observacion = null): void
    {
        $pendientes = array_values(array_filter($this->entregablesFase($clave, $orden, true), fn ($e) => $e['estado'] !== 'completado'));
        foreach ($pendientes as $i => $e) {
            $this->entregar($consultor, $e['id'], $fin - 9 + $i);
        }
        if ($observacion && $pendientes) {
            $primero = $pendientes[0]['id'];
            $this->api->dia($fin - 7, '10:30');
            $obs = $this->api($jefe, 'POST', "entregables/{$primero}/mensajes", ['contenido' => '<p>'.e($observacion).'</p>', 'accion' => 'observar']);
            $this->api->dia($fin - 6, '16:45');
            $this->api($consultor, 'POST', "entregables/{$primero}/mensajes", [
                'contenido' => '<p>Corregido. Adjunto la versión actualizada con lo solicitado.</p>', 'parent_id' => $obs['mensaje_id'], 'accion' => 'entregar',
            ], ['adjuntos' => [$this->pdf($pendientes[0]['titulo'], $clave)]]);
        }
        $this->api->dia($fin - 4, '11:00');
        foreach ($pendientes as $i => $e) {
            $calificable = Entregable::whereKey($e['id'])->value('rubrica_id') !== null;
            $this->api($jefe, 'POST', "entregables/{$e['id']}/completar", [
                ...($calificable ? ['notas' => $this->notas($nota + ($i % 2))] : []),
                'comentario' => $i === 0 ? 'Cumple con lo solicitado. Buen trabajo.' : 'Conforme.',
            ]);
        }

        $faseId = $this->proyectos[$clave]['fases'][$orden];
        $nombre = ProyectoFase::whereKey($faseId)->value('nombre');
        $this->api->dia($fin - 2, '10:00');
        $this->api($consultor, 'POST', "proyecto-fases/{$faseId}/informe/presentar", [
            'analisis' => '<p>En la fase "'.e($nombre).'" se cumplieron las actividades previstas con la participación de la entidad. '
                .'Los entregables fueron revisados y completados; los indicadores asociados muestran el avance esperado.</p>'
                .'<p>Para la siguiente fase se recomienda mantener las reuniones quincenales de coordinación.</p>',
        ]);
        $this->api->dia($fin - 1, '11:30');
        $this->api($jefe, 'POST', "proyecto-fases/{$faseId}/aprobar", [
            'notas' => $this->notas($nota), 'comentario' => 'Fase aprobada. Se cumplieron los entregables y el informe de hito.',
        ]);
    }

    /** @return array<int, array{id: int, titulo: string, estado: string}> entregables del ciclo actual de la fase */
    private function entregablesFase(string $clave, int $orden, bool $todos = false): array
    {
        $fase = ProyectoFase::findOrFail($this->proyectos[$clave]['fases'][$orden]);

        return Entregable::where('proyecto_fase_id', $fase->id)->where('ciclo', $fase->ciclo_actual)->where('tipo', 'entregable')
            ->when(! $todos, fn ($q) => $q->whereNotNull('fase_entregable_base_id'))
            ->orderBy('id')->get(['id', 'titulo', 'estado'])->map(fn ($e) => $e->only(['id', 'titulo', 'estado']))->all();
    }

    private function entregar(string $consultor, int $entregableId, int $dia): void
    {
        $entregable = Entregable::with('proyecto:id,codigo')->findOrFail($entregableId);
        $this->api->dia($dia, '17:00');
        $this->api($consultor, 'POST', "entregables/{$entregableId}/mensajes", [
            'contenido' => DatosDemo::textoEntrega($entregable->titulo), 'accion' => 'entregar',
        ], ['adjuntos' => [$this->archivos->pdf($entregable->titulo.' - '.$entregable->proyecto->codigo, $entregable->titulo,
            $entregable->proyecto->codigo, DatosDemo::parrafosPdf($entregable->titulo, $entregable->proyecto->codigo))]]);
    }

    /** notas[criterio] alrededor de una nota base (escala 0 a 20). */
    private function notas(int $base): array
    {
        $notas = [];
        foreach ($this->criterios as $i => $id) {
            $notas[$id] = max(11, min(20, $base + [0, 1, -1, 1][$i % 4]));
        }

        return $notas;
    }

    /**
     * Registra un acta. participantes: username o ['contacto', indice de la entidad del proyecto].
     * acuerdos: [descripcion, responsable (username|null), responsable externo, dia de compromiso, cumplido, crear actividad, fase].
     * $marcar = marca la lectura de todos y los acuerdos indicados como cumplidos.
     */
    private function acta(string $quien, string $clave, int $dia, array $d, bool $marcar = false): int
    {
        $proyecto = Proyecto::findOrFail($this->proyectos[$clave]['id']);
        $contactos = collect($this->entidades)->firstWhere('id', $proyecto->entidad_id)['contactos'];
        $this->api->dia($dia, '17:30');
        $r = $this->api($quien, 'POST', "proyectos/{$proyecto->id}/actas", [
            ...collect($d)->except(['participantes', 'acuerdos'])->all(),
            'fecha' => $this->api->fecha($dia),
            'hora_inicio' => $d['hora_inicio'] ?? '10:00', 'hora_fin' => $d['hora_fin'] ?? '11:30',
            'participantes' => array_map(fn ($p) => is_array($p) ? ['entidad_contacto_id' => $contactos[$p[1]]] : ['user_id' => $this->u[$p]->id], $d['participantes']),
            'acuerdos' => array_map(fn ($a) => [
                'descripcion' => $a[0],
                'responsable_id' => $a[1] ? $this->u[$a[1]]->id : null,
                'responsable_nombre' => $a[2],
                'fecha_compromiso' => $this->api->fecha($a[3]),
                'cumplido' => false,
                'crear_actividad' => $a[5] ?? false,
                'proyecto_fase_id' => isset($a[6]) ? $this->proyectos[$clave]['fases'][$a[6]] : null,
            ], $d['acuerdos'] ?? []),
        ]);
        $acta = $r['acta']['id'];
        $this->cumplidos[$acta] = array_keys(array_filter(array_map(fn ($a) => $a[4], $d['acuerdos'] ?? [])));
        if ($marcar) {
            $this->lecturaYCumplimiento($quien, $acta, $dia + 3);
        }

        return $acta;
    }

    /** @var array<int, int[]> acta => posiciones de los acuerdos que se cumplen */
    private array $cumplidos = [];

    private function lecturaYCumplimiento(string $quien, int $acta, int $dia): void
    {
        if (! empty($this->marcadas[$acta])) {
            return;
        }
        $this->marcadas[$acta] = true;
        $this->api->dia($dia, '12:15');
        $participantes = ActaParticipante::where('acta_id', $acta)->pluck('id')->all();
        $this->api($quien, 'POST', "actas/{$acta}/lectura", ['participantes' => $participantes, 'leido' => true]);
        $acuerdos = ActaAcuerdo::where('acta_id', $acta)->orderBy('orden')->pluck('id')->all();
        foreach ($this->cumplidos[$acta] ?? [] as $posicion) {
            if (isset($acuerdos[$posicion])) {
                $this->api($quien, 'PUT', "acta-acuerdos/{$acuerdos[$posicion]}", ['cumplido' => true]);
            }
        }
    }

    /** @var array<int, bool> */
    private array $marcadas = [];

    /**
     * Agrega actividades: [fase, nombre, dia inicio, dia fin (null = hito), responsable].
     * @return int[] ids en el mismo orden
     */
    private function cronograma(string $quien, string $clave, int $dia, array $actividades): array
    {
        $proyecto = $this->proyectos[$clave];
        $this->api->dia($dia, '15:00');
        $ids = [];
        foreach ($actividades as $orden => [$fase, $nombre, $inicio, $fin, $responsable]) {
            $r = $this->api($quien, 'POST', "proyectos/{$proyecto['id']}/actividades", [
                'proyecto_fase_id' => $proyecto['fases'][$fase], 'nombre' => $nombre, 'es_hito' => $fin === null,
                'fecha_inicio' => $this->api->fecha($inicio), 'fecha_fin' => $fin === null ? null : $this->api->fecha($fin),
                'responsable_id' => $responsable ? $this->u[$responsable]->id : null, 'avance' => 0, 'orden' => $orden + 1,
            ]);
            $ids[] = $r['actividad']['id'];
        }

        return $ids;
    }

    private function avance(string $quien, int $actividad, int $dia, int $avance): void
    {
        $this->api->dia($dia, '18:00');
        $this->api($quien, 'PUT', "actividades/{$actividad}/avance", ['avance' => $avance]);
    }

    private function indicador(string $quien, string $clave, string $nombre, string $unidad, float $base, float $meta, ?int $fase, string $medio): int
    {
        $proyecto = $this->proyectos[$clave];
        $this->api->avanzar(5, 15);
        $r = $this->api($quien, 'POST', "proyectos/{$proyecto['id']}/indicadores", [
            'nombre' => $nombre, 'unidad' => $unidad, 'linea_base' => $base, 'meta' => $meta,
            'fecha_meta' => Proyecto::whereKey($proyecto['id'])->value('fecha_fin')?->toDateString(),
            'medio_verificacion' => $medio, 'proyecto_fase_id' => $fase ? $proyecto['fases'][$fase] : null,
        ]);

        return $r['indicador']['id'];
    }

    private function medir(string $quien, int $indicador, int $dia, float $valor, ?string $comentario): void
    {
        $this->api->dia($dia, '12:00');
        $this->api($quien, 'POST', "indicadores/{$indicador}/mediciones", [
            'fecha' => $this->api->fecha($dia), 'valor' => $valor, 'comentario' => $comentario,
        ]);
    }

    private function resultado(string $quien, string $clave, int $dia, string $tipo, string $titulo, string $descripcion, ?int $fase, bool $publico, bool $conformidad = false): void
    {
        $proyecto = $this->proyectos[$clave];
        $this->api->dia($dia, '16:10');
        $this->api($quien, 'POST', "proyectos/{$proyecto['id']}/resultados", [
            'tipo_resultado_id' => $this->item('tipos_resultado', $tipo), 'titulo' => $titulo, 'descripcion' => $descripcion,
            'fecha' => $this->api->fecha($dia), 'proyecto_fase_id' => $fase ? $proyecto['fases'][$fase] : null,
            'es_publico' => $publico, 'requiere_conformidad' => $conformidad,
        ], ['evidencias' => [$this->pdf($titulo, $clave)]]);
    }

    private function pdf(string $titulo, string $clave): \Illuminate\Http\UploadedFile
    {
        $codigo = $this->proyectos[$clave]['codigo'] ?? '';

        return $this->archivos->pdf(trim($titulo.' - '.$codigo, ' -'), $titulo, $codigo, DatosDemo::parrafosPdf($titulo, $codigo));
    }

    private function api(string $quien, string $metodo, string $uri, array $datos = [], array $archivos = []): array
    {
        $usuario = $this->u[$quien] ?? throw new RuntimeException("Usuario de demostración desconocido: {$quien}");

        return $this->api->peticion($usuario, $this->perfil[$quien], $metodo, $uri, $datos, $archivos);
    }

    /** @var array<string, int> */
    private array $items = [];

    private function item(string $catalogo, string $nombre): int
    {
        $clave = $catalogo.'|'.$nombre;
        if (! isset($this->items[$clave])) {
            $id = CatalogoItem::where('catalogo_id', Catalogo::where('codigo', $catalogo)->value('id'))->where('nombre', $nombre)->value('id');
            $this->items[$clave] = $id ?? throw new RuntimeException("Falta el elemento \"{$nombre}\" en el catálogo {$catalogo}.");
        }

        return $this->items[$clave];
    }

    private function paso(string $texto): void
    {
        if ($this->log) {
            ($this->log)($texto);
        }
    }
}
