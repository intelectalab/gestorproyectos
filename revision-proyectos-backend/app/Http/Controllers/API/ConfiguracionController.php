<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Constancia;
use App\Models\ModuloOpcional;
use App\Models\Rol;
use App\Services\Actividad;
use App\Services\AvanceProyecto;
use App\Services\Configuracion;
use App\Services\Constancias;
use App\Services\ConsultaExterna;
use Barryvdh\DomPDF\Facade\Pdf;
use App\Services\HtmlSeguro;
use App\Services\ModulosOpcionales;
use App\Services\Personalizacion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * Configuracion general: institucion, inicio de sesion, apariencia (la seguridad
 * esta en SeguridadController),
 * consultas externas, proyectos y semaforo. El correo de envio esta en CorreoController.
 */
class ConfiguracionController extends Controller
{
    /** Iconos permitidos en las tarjetas del login. */
    public const ICONOS_LOGIN = ['Layers', 'FileCheck2', 'Award', 'ClipboardCheck', 'Users', 'Building2', 'ShieldCheck', 'GraduationCap', 'Briefcase', 'Eye'];

    /** clave => [reglas, nombre para los mensajes] */
    private static function reglas(): array
    {
        return [
            'institucion.nombre_sistema' => [['required', 'string', 'max:120'], 'nombre del sistema'],
            'institucion.nombre' => [['required', 'string', 'max:150'], 'nombre de la institución'],
            'institucion.sigla' => [['required', 'string', 'max:10'], 'sigla'],
            'institucion.desarrollado_por' => [['nullable', 'string', 'max:120'], 'desarrollado por'],
            'institucion.desarrollado_url' => [['nullable', 'url', 'max:255'], 'dirección URL del desarrollador'],
            'institucion.direccion' => [['nullable', 'string', 'max:255'], 'dirección'],
            'institucion.telefono' => [['nullable', 'string', 'max:30'], 'teléfono'],
            'institucion.correo' => [['nullable', 'email', 'max:150'], 'correo de la institución'],
            'institucion.pie_pdf' => [['nullable', 'string', 'max:500'], 'pie de página de los PDF'],
            'institucion.politica_privacidad' => [['nullable', 'string', 'max:100000'], 'política de privacidad'],
            'institucion.politica_version' => [['required', 'string', 'max:20'], 'versión de la política de privacidad'],
            'login.titulo' => [['required', 'string', 'max:80'], 'título del login'],
            'login.titulo_resaltado' => [['nullable', 'string', 'max:80'], 'título resaltado'],
            'login.descripcion' => [['nullable', 'string', 'max:300'], 'descripción del login'],
            'login.tarjetas' => [['nullable', 'array', 'max:3'], 'tarjetas del login'],
            'apariencia.color_primario' => [['required', 'regex:/^#[0-9A-Fa-f]{6}$/'], 'color principal'],
            'apariencia.color_acento' => [['required', 'regex:/^#[0-9A-Fa-f]{6}$/'], 'color de acento'],
            'consultas.ruc_activa' => [['required', 'boolean'], 'consulta de RUC'],
            'consultas.dni_activa' => [['required', 'boolean'], 'consulta de DNI'],
            'consultas.proveedor' => [['required', Rule::in(['apis_net_pe', 'decolecta'])], 'proveedor de consultas'],
            'consultas.token' => [['nullable', 'string', 'max:500'], 'token de consultas'],
            'proyectos.prefijo_codigo' => [['required', 'string', 'max:10', 'regex:/^[A-Z0-9]+$/'], 'prefijo del código de proyecto'],
            'proyectos.exigir_documentos_ejecucion' => [['required', 'boolean'], 'exigir documentos obligatorios'],
            'hitos.exigir_informe' => [['required', 'boolean'], 'exigir el informe de hito'],
            'hitos.umbral_cumplimiento' => [['required', 'integer', 'min:0', 'max:100'], 'umbral de cumplimiento del informe de hito'],
            'constancias.prefijo_codigo' => [['required', 'string', 'max:10', 'regex:/^[A-Z0-9]+$/'], 'prefijo del código de constancia'],
            'constancias.titulo' => [['required', 'string', 'max:150'], 'título de la constancia'],
            'constancias.firmante_nombre' => [['nullable', 'string', 'max:150'], 'nombre de quien firma'],
            'constancias.firmante_cargo' => [['nullable', 'string', 'max:150'], 'cargo de quien firma'],
            'portal.activo' => [['required', 'boolean'], 'portal público'],
            'portal.titulo' => [['required', 'string', 'max:150'], 'título del portal'],
            'portal.descripcion' => [['nullable', 'string', 'max:400'], 'descripción del portal'],
            'semaforo.rojo_puntos' => [['required', 'integer', 'min:2', 'max:50'], 'puntos para el rojo'],
            'semaforo.ambar_puntos' => [['required', 'integer', 'min:1', 'max:49'], 'puntos para el ámbar'],
            'semaforo.ambar_dias' => [['required', 'integer', 'min:1', 'max:30'], 'días de aviso antes del vencimiento'],

            // Personalizacion visual
            'apariencia.logo_oscuro' => [['nullable', self::reglaArchivo('logo_oscuro')], 'logo para fondo oscuro'],
            'apariencia.favicon' => [['nullable', self::reglaArchivo('favicon')], 'ícono de la pestaña'],
            'apariencia.tipografia' => [['required', Rule::in(array_keys(self::TIPOGRAFIAS))], 'tipografía'],
            'apariencia.radio' => [['required', Rule::in(['cuadrado', 'suave', 'redondeado'])], 'esquinas'],
            'login.fondo' => [['required', Rule::in(['cuadricula', 'puntos', 'ondas', 'liso', 'imagen'])], 'fondo del panel del login'],
            'login.fondo_imagen' => [['nullable', self::reglaArchivo('fondo_login')], 'imagen de fondo del login'],
            'login.panel_posicion' => [['required', Rule::in(['izquierda', 'derecha'])], 'posición del panel'],
            'login.mostrar_perfiles' => [['required', 'boolean'], 'mostrar la elección de perfil'],
            'login.aviso_texto' => [['nullable', 'string', 'max:300'], 'aviso temporal'],
            'login.aviso_hasta' => [['nullable', 'required_with:login.aviso_texto', 'date_format:Y-m-d H:i,Y-m-d\TH:i'], 'fecha de fin del aviso'],
            'portal.encabezado_propio' => [['required', 'boolean'], 'encabezado propio del portal'],
            'portal.encabezado_titulo' => [['nullable', 'required_if_accepted:portal.encabezado_propio', 'string', 'max:120'], 'título del encabezado del portal'],
            'portal.encabezado_subtitulo' => [['nullable', 'string', 'max:200'], 'subtítulo del encabezado del portal'],
            'portal.sitio_web' => [['nullable', 'url:http,https', 'max:255'], 'sitio web de la institución'],
            'portal.contacto' => [['nullable', 'string', 'max:255', self::reglaContacto()], 'contacto del portal'],
            'portal.mostrar_politica' => [['required', 'boolean'], 'enlace a la política de privacidad'],
            'pdf.franjas' => [['required', 'boolean'], 'franjas de color de los PDF'],
            'constancias.firma_imagen' => [['nullable', self::reglaArchivo('firma')], 'firma escaneada'],
        ];
    }

    /** Tipografias incluidas en el frontend (archivos locales, sin servicios externos). */
    public const TIPOGRAFIAS = ['inter' => 'Inter', 'source_sans' => 'Source Sans 3', 'nunito_sans' => 'Nunito Sans', 'sistema' => 'Fuente del sistema'];

    /** Claves de cada seccion que se pueden restablecer a sus valores originales. */
    public const RESTABLECIBLES = [
        'apariencia' => ['apariencia.color_primario', 'apariencia.color_acento', 'apariencia.logo_oscuro', 'apariencia.favicon', 'apariencia.tipografia', 'apariencia.radio'],
        'login' => ['login.titulo', 'login.titulo_resaltado', 'login.descripcion', 'login.tarjetas', 'login.fondo', 'login.fondo_imagen', 'login.panel_posicion', 'login.mostrar_perfiles', 'login.aviso_texto', 'login.aviso_hasta'],
        'portal' => ['portal.titulo', 'portal.descripcion', 'portal.encabezado_propio', 'portal.encabezado_titulo', 'portal.encabezado_subtitulo', 'portal.sitio_web', 'portal.contacto', 'portal.mostrar_politica'],
        'constancias' => ['constancias.titulo', 'constancias.firma_imagen', 'pdf.franjas'],
    ];

    /** La ruta debe ser un archivo de ese tipo subido con "configuracion/archivo/{tipo}". */
    private static function reglaArchivo(string $tipo): \Closure
    {
        return function (string $atributo, mixed $valor, \Closure $fallar) use ($tipo) {
            if (! Personalizacion::rutaValida($tipo, $valor)) {
                $fallar('El archivo de '.Personalizacion::ARCHIVOS[$tipo]['nombre'].' no existe en el servidor. Vuelva a subirlo.');
            }
        };
    }

    /** Contacto del portal: un correo o una direccion web. */
    private static function reglaContacto(): \Closure
    {
        return function (string $atributo, mixed $valor, \Closure $fallar) {
            $texto = trim((string) $valor);
            if (filter_var($texto, FILTER_VALIDATE_EMAIL) === false && ! preg_match('#^https?://[^\s/]+\.[^\s]+$#i', $texto)) {
                $fallar('El contacto debe ser un correo (por ejemplo informes@institucion.edu.pe) o una dirección web que empiece con https://.');
            }
        };
    }

    public function show(): JsonResponse
    {
        $valores = [];
        foreach (array_keys(self::reglas()) as $clave) {
            data_set($valores, $clave, Configuracion::tipo($clave) === 'secreto' ? null : Configuracion::valor($clave));
        }

        return response()->json([
            'valores' => $valores,
            'tiene_token' => Configuracion::crudo('consultas.token') !== null,
            'logo_url' => self::urlLogo(),
            // Archivos de la personalizacion ya guardados (la firma se lee con sesion).
            'archivos' => collect(Personalizacion::ARCHIVOS)->map(fn ($d, $tipo) => [
                'ruta' => Configuracion::valor($d['clave']),
                'url' => Personalizacion::url($tipo),
            ])->all(),
            'originales' => collect(self::RESTABLECIBLES)->map(fn ($claves) => Personalizacion::originales($claves))->all(),
            'tipografias' => self::TIPOGRAFIAS,
            'iconos_login' => self::ICONOS_LOGIN,
            'proveedores' => ConsultaExterna::proveedores(),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $reglas = [];
        $nombres = [];
        foreach (self::reglas() as $clave => [$regla, $nombre]) {
            $reglas[$clave] = $regla;
            $nombres[$clave] = $nombre;
        }
        $reglas['login.tarjetas.*.icono'] = ['required', Rule::in(self::ICONOS_LOGIN)];
        $reglas['login.tarjetas.*.titulo'] = ['required', 'string', 'max:40'];
        $reglas['login.tarjetas.*.texto'] = ['required', 'string', 'max:90'];
        $nombres['login.tarjetas.*.titulo'] = 'título de la tarjeta';
        $nombres['login.tarjetas.*.texto'] = 'texto de la tarjeta';
        $nombres['login.tarjetas.*.icono'] = 'icono de la tarjeta';

        $validado = $request->validate($reglas, [
            'apariencia.color_primario.regex' => 'El color principal debe tener el formato #RRGGBB, por ejemplo #1D4F91.',
            'apariencia.color_acento.regex' => 'El color de acento debe tener el formato #RRGGBB, por ejemplo #D97706.',
            'proyectos.prefijo_codigo.regex' => 'El prefijo solo puede tener letras mayúsculas y números, sin espacios (por ejemplo PIA).',
        ], $nombres);

        if (Arr::has($validado, 'semaforo.ambar_puntos') && data_get($validado, 'semaforo.ambar_puntos') >= data_get($validado, 'semaforo.rojo_puntos')) {
            throw ValidationException::withMessages([
                'semaforo.ambar_puntos' => 'Los puntos del ámbar deben ser menores que los del rojo.',
            ]);
        }

        $activaConsultas = data_get($validado, 'consultas.ruc_activa') || data_get($validado, 'consultas.dni_activa');
        if ($activaConsultas && ! data_get($validado, 'consultas.token') && Configuracion::crudo('consultas.token') === null) {
            throw ValidationException::withMessages([
                'consultas.token' => 'Para activar las consultas en línea ingrese el token del proveedor.',
            ]);
        }

        // Solo las claves que llegaron: una clave ausente no se borra.
        $valores = [];
        foreach (array_keys(self::reglas()) as $clave) {
            if (Arr::has($validado, $clave)) {
                $valores[$clave] = data_get($validado, $clave);
            }
        }

        // Aviso temporal del login: se guarda como "AAAA-MM-DD HH:MM" (hora de Lima). Una fecha
        // de fin nueva debe ser futura; si no cambio, se puede guardar aunque ya haya pasado.
        if (array_key_exists('login.aviso_texto', $valores) && trim((string) $valores['login.aviso_texto']) === '') {
            $valores['login.aviso_hasta'] = null;
        }
        if (! empty($valores['login.aviso_hasta'])) {
            $valores['login.aviso_hasta'] = str_replace('T', ' ', $valores['login.aviso_hasta']);
            if ($valores['login.aviso_hasta'] !== Configuracion::crudo('login.aviso_hasta')
                && ! Personalizacion::avisoVigente('x', $valores['login.aviso_hasta'])) {
                throw ValidationException::withMessages([
                    'login.aviso_hasta' => 'La fecha de fin del aviso debe ser posterior a la hora actual (hora de Lima).',
                ]);
            }
        }
        // Fondo con imagen: debe haber una imagen subida.
        if (($valores['login.fondo'] ?? null) === 'imagen'
            && empty(array_key_exists('login.fondo_imagen', $valores) ? $valores['login.fondo_imagen'] : Configuracion::valor('login.fondo_imagen'))) {
            throw ValidationException::withMessages(['login.fondo' => 'Para usar una imagen de fondo, primero suba la imagen.']);
        }

        // La politica se muestra como HTML: se limpia igual que el resto de textos enriquecidos.
        if (array_key_exists('institucion.politica_privacidad', $valores)) {
            $limpio = HtmlSeguro::limpiar($valores['institucion.politica_privacidad']);
            $valores['institucion.politica_privacidad'] = HtmlSeguro::estaVacio($limpio) ? null : $limpio;
        }

        // Protección de marca de desarrollador: solo modificable por el superadministrador.
        if (! $request->user()->es_superadmin) {
            unset($valores['institucion.desarrollado_por'], $valores['institucion.desarrollado_url']);
        }

        [$antes, $despues] = Configuracion::guardar($valores, $request->user()->id);
        if ($despues) {
            Actividad::registrar('configuracion', 'editar', 'Editó la configuración general ('.count($despues).' dato(s))', null, $antes, $despues);
        }
        // Nuevos umbrales del semaforo: se recalculan los proyectos en ejecucion.
        if (collect($despues)->keys()->contains(fn ($k) => str_starts_with($k, 'semaforo.'))) {
            AvanceProyecto::recalcularEnEjecucion();
        }

        return response()->json([
            'message' => $despues ? 'Configuración guardada. Los usuarios verán los cambios al recargar la página.' : 'No hay cambios que guardar.',
        ]);
    }

    /** Modulos opcionales: se encienden o se apagan; al apagarlos los datos se conservan. */
    public function modulos(): JsonResponse
    {
        return response()->json([
            'modulos' => ModuloOpcional::orderBy('orden')->get()->map(fn (ModuloOpcional $m) => [
                'clave' => $m->clave,
                'nombre' => etiqueta('modulo.'.$m->clave, 'plural'),
                'descripcion' => $m->descripcion,
                'activo' => $m->activo,
            ])->values(),
        ]);
    }

    public function guardarModulos(Request $request): JsonResponse
    {
        $claves = ModuloOpcional::pluck('clave')->all();
        $datos = $request->validate([
            'modulos' => ['required', 'array'],
            'modulos.*' => ['boolean'],
        ]);
        $desconocidos = array_diff(array_keys($datos['modulos']), $claves);
        if ($desconocidos) {
            throw ValidationException::withMessages(['modulos' => 'Módulo desconocido: '.implode(', ', $desconocidos).'.']);
        }

        $antes = [];
        $despues = [];
        foreach ($datos['modulos'] as $clave => $activo) {
            $modulo = ModuloOpcional::where('clave', $clave)->first();
            if ($modulo->activo !== (bool) $activo) {
                $antes[$clave] = $modulo->activo;
                $despues[$clave] = (bool) $activo;
                $modulo->update(['activo' => (bool) $activo, 'updated_by' => $request->user()->id]);
            }
        }
        ModulosOpcionales::limpiar();
        // El perfil contraparte solo aparece en el login (y sus sesiones solo valen) con el modulo encendido.
        if (array_key_exists('contraparte', $despues)) {
            Rol::where('slug', 'contraparte')->update(['activo' => $despues['contraparte']]);
        }
        if ($despues) {
            $texto = collect($despues)->map(fn ($v, $k) => ($v ? 'encendió ' : 'apagó ').etiqueta('modulo.'.$k))->implode(', ');
            Actividad::registrar('configuracion', 'modulos', 'Módulos opcionales: '.$texto, null, $antes, $despues);
        }

        return response()->json([
            'message' => $despues ? 'Módulos guardados. Los usuarios verán los cambios al recargar la página.' : 'No hay cambios que guardar.',
        ]);
    }

    public function subirLogo(Request $request): JsonResponse
    {
        $request->validate([
            'logo' => ['bail', 'required', 'file', 'mimes:png,jpg,jpeg,webp', 'max:1024', 'dimensions:max_width=2000,max_height=2000'],
        ], [
            'logo.mimes' => 'El logo debe ser una imagen PNG, JPG o WEBP.',
            'logo.max' => 'El logo no debe pesar más de 1 MB.',
            'logo.dimensions' => 'El logo no debe medir más de 2000 x 2000 píxeles.',
        ], ['logo' => 'logo']);

        $archivo = $request->file('logo');
        $ruta = $archivo->storeAs('institucion', 'logo-'.now()->format('YmdHis').'.'.$archivo->extension(), 'local');

        [$antes, $despues] = Configuracion::guardar(['institucion.logo' => $ruta], $request->user()->id);
        Actividad::registrar('configuracion', 'editar', 'Cambió el logo de la institución', null, $antes, $despues);

        return response()->json(['message' => 'Logo actualizado.', 'logo_url' => self::urlLogo()]);
    }

    public function quitarLogo(Request $request): JsonResponse
    {
        // El archivo se conserva en el servidor; solo deja de usarse.
        [$antes, $despues] = Configuracion::guardar(['institucion.logo' => null], $request->user()->id);
        if ($despues) {
            Actividad::registrar('configuracion', 'editar', 'Quitó el logo de la institución', null, $antes, $despues);
        }

        return response()->json(['message' => 'Se quitó el logo. Se mostrará la sigla en su lugar.']);
    }

    /**
     * Sube un archivo de la personalizacion (logo oscuro, favicon, fondo del login o firma).
     * Solo lo guarda en el disco privado y devuelve su ruta: la configuracion lo usa
     * recien cuando se pulsa "Guardar", asi nadie lo ve antes.
     */
    public function subirArchivo(Request $request, string $tipo): JsonResponse
    {
        $def = Personalizacion::ARCHIVOS[$tipo] ?? abort(404, 'Ese tipo de archivo no se puede subir en la configuración.');
        $extensiones = implode(', ', array_map('strtoupper', array_diff($def['ext'], ['jpeg'])));
        $reglas = ['bail', 'required', 'file', 'mimes:'.implode(',', $def['ext']), 'max:'.$def['kb']];
        if ($def['lado']) {
            $reglas[] = 'dimensions:max_width='.$def['lado'].',max_height='.$def['lado'];
        }
        $request->validate(['archivo' => $reglas], [
            'archivo.required' => 'Elija el archivo de '.$def['nombre'].'.',
            'archivo.mimes' => 'El archivo de '.$def['nombre'].' debe ser '.$extensiones.'.',
            'archivo.max' => 'El archivo de '.$def['nombre'].' no debe pesar más de '.($def['kb'] >= 1024 ? ($def['kb'] / 1024).' MB' : $def['kb'].' KB').'.',
            'archivo.dimensions' => 'La imagen de '.$def['nombre'].' no debe medir más de '.$def['lado'].' x '.$def['lado'].' píxeles.',
        ], ['archivo' => $def['nombre']]);

        $archivo = $request->file('archivo');
        $extension = strtolower($archivo->extension() ?: $archivo->getClientOriginalExtension());
        if (! in_array($extension, $def['ext'], true)) {
            throw ValidationException::withMessages(['archivo' => 'El archivo de '.$def['nombre'].' debe ser '.$extensiones.'.']);
        }
        $ruta = $archivo->storeAs('institucion', $def['prefijo'].'-'.now()->format('YmdHis').'-'.strtolower(\Illuminate\Support\Str::random(6)).'.'.$extension, 'local');

        return response()->json([
            'message' => 'Archivo listo. Pulse "Guardar cambios" para que todos lo vean.',
            'ruta' => $ruta,
        ]);
    }

    /** Archivo de la personalizacion con sesion (la firma no es publica). Acepta una ruta sin guardar. */
    public function verArchivo(Request $request, string $tipo): BinaryFileResponse
    {
        $def = Personalizacion::ARCHIVOS[$tipo] ?? abort(404, 'Ese tipo de archivo no existe en la configuración.');
        $ruta = $request->filled('ruta') ? $request->input('ruta') : Configuracion::valor($def['clave']);
        if (! Personalizacion::rutaValida($tipo, $ruta)) {
            abort(404, 'No hay archivo de '.$def['nombre'].' configurado.');
        }

        return response()->file(Storage::disk('local')->path($ruta), ['Cache-Control' => 'private, max-age=300']);
    }

    /**
     * Vista previa en PDF de una constancia de ejemplo con los valores del formulario,
     * sin guardar nada. Recibe los mismos nombres de campo que "Guardar".
     */
    public function vistaPreviaConstancia(Request $request): Response
    {
        $reglas = [];
        $nombres = [];
        foreach (['institucion.nombre', 'institucion.sigla', 'institucion.pie_pdf', 'apariencia.color_primario', 'constancias.titulo',
            'constancias.firmante_nombre', 'constancias.firmante_cargo', 'constancias.firma_imagen', 'pdf.franjas'] as $clave) {
            [$regla, $nombre] = self::reglas()[$clave];
            // Lo que no llega se toma de la configuracion guardada.
            $reglas[$clave] = array_map(fn ($r) => $r === 'required' ? 'sometimes' : $r, $regla);
            $nombres[$clave] = $nombre;
        }
        $datos = $request->validate($reglas, [
            'apariencia.color_primario.regex' => 'El color principal debe tener el formato #RRGGBB, por ejemplo #1D4F91.',
        ], $nombres);
        $v = fn (string $clave, $porDefecto = null) => Arr::has($datos, $clave) ? data_get($datos, $clave) : Configuracion::valor($clave, $porDefecto);

        $marca = Personalizacion::marcaPdf([
            'institucion.nombre' => $v('institucion.nombre'),
            'institucion.sigla' => $v('institucion.sigla'),
            'institucion.pie_pdf' => $v('institucion.pie_pdf'),
            'apariencia.color_primario' => $v('apariencia.color_primario', '#1D4F91'),
            'pdf.franjas' => $v('pdf.franjas', true),
        ]);

        $constancia = new Constancia([
            'codigo' => Configuracion::valor('constancias.prefijo_codigo', 'CST').'-'.now()->format('Y').'-0000',
            'estado' => 'vigente',
            'nota_final' => 17.5,
        ]);
        $constancia->emitida_at = now();
        $constancia->datos = [
            'proyecto_codigo' => Configuracion::valor('proyectos.prefijo_codigo', 'PIA').'-'.now()->format('Y').'-0001',
            'titulo' => 'Proyecto de ejemplo para la vista previa',
            'entidad' => 'Entidad de ejemplo S.A.C.',
            'fecha_inicio' => now()->subYear()->format('Y-m-d'),
            'fecha_fin' => now()->format('Y-m-d'),
            'escala_max' => 20,
            'jefes' => [['nombre' => 'Nombre del jefe de proyecto', 'cargo' => 'Jefe de proyecto principal']],
            'consultores' => [['nombre' => 'Nombre del consultor', 'cargo' => 'Consultor principal']],
            'titulo_constancia' => $v('constancias.titulo', 'Constancia'),
            'firmante_nombre' => $v('constancias.firmante_nombre'),
            'firmante_cargo' => $v('constancias.firmante_cargo'),
            'firma_imagen' => $v('constancias.firma_imagen'),
            'institucion' => $marca['nombre'],
        ];

        return Pdf::loadView('pdf.constancia', [
            'c' => $constancia,
            'd' => $constancia->datos,
            'qr' => Constancias::qr($constancia),
            'logo' => $marca['logo'],
            'sigla' => $marca['sigla'],
            'color' => $marca['color'],
            'pie' => $marca['pie'],
            'marca' => $marca,
            'firma' => Personalizacion::dataUri($constancia->datos['firma_imagen']),
            'ejemplo' => true,
        ])->setPaper('a4', 'landscape')->setOption('isFontSubsettingEnabled', true)
            ->stream('Vista previa de constancia.pdf');
    }

    /** URL publica del logo con version para que el navegador no muestre uno viejo. */
    public static function urlLogo(): ?string
    {
        $ruta = Configuracion::valor('institucion.logo');
        if (! $ruta || ! Storage::disk('local')->exists($ruta)) {
            return null;
        }

        return url('/api/publico/logo').'?v='.md5($ruta);
    }
}
