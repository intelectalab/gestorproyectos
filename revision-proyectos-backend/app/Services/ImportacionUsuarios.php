<?php

namespace App\Services;

use App\Exports\PlantillaUsuariosExport;
use App\Http\Controllers\API\UsuarioController;
use App\Imports\LecturaExcel;
use App\Models\Catalogo;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Maatwebsite\Excel\Facades\Excel;

/**
 * Importacion de usuarios desde la plantilla de Excel.
 *  - revisar(): valida cada fila (formato, duplicados en el sistema, en la Papelera y en el mismo archivo).
 *  - importar(): crea solo las filas validas, con contrasena temporal y cambio obligatorio al ingresar.
 * Se importan los perfiles administrador, jefe y consultor (la contraparte se crea desde el contacto).
 */
class ImportacionUsuarios
{
    public const MAX_FILAS = 500;

    private const PERFILES = ['administrador', 'jefe', 'consultor'];

    private const TIPOS_DOCUMENTO = ['DNI', 'CE', 'PASAPORTE'];

    /** Nombres visibles de los perfiles importables y de las areas, para la plantilla. */
    public static function plantilla(): PlantillaUsuariosExport
    {
        return new PlantillaUsuariosExport(
            self::roles()->map(fn ($r) => $r->nombre_visible)->values()->all(),
            self::areas()->keys()->values()->all(),
        );
    }

    /** @return array{filas: array, validas: int, con_errores: int} */
    public static function revisar(UploadedFile $archivo): array
    {
        $hojas = Excel::toArray(new LecturaExcel(), $archivo);
        $filas = array_slice($hojas[0] ?? [], 1, null, true);

        $roles = self::roles();
        $areas = self::areas();
        $vistos = ['documento' => [], 'email' => [], 'username' => []];
        $resultado = [];

        foreach ($filas as $indice => $celdas) {
            $c = array_pad(array_map(fn ($v) => is_string($v) ? trim($v) : (is_numeric($v) ? (string) $v : $v), $celdas), 9, null);
            [$tipo, $numero, $nombres, $apellidos, $email, $celular, $username, $perfiles, $area] = array_slice($c, 0, 9);
            if (collect([$tipo, $numero, $nombres, $apellidos, $email, $username])->every(fn ($v) => $v === null || $v === '')) {
                continue; // fila vacia
            }
            if (is_string($nombres) && str_starts_with(mb_strtolower($nombres), 'ejemplo:')) {
                continue; // fila de ejemplo de la plantilla
            }
            if (count($resultado) >= self::MAX_FILAS) {
                $resultado[] = ['fila' => $indice + 1, 'datos' => null, 'errores' => ['Se revisan hasta '.self::MAX_FILAS.' usuarios por archivo.']];
                break;
            }

            $datos = [
                'tipo_documento' => mb_strtoupper((string) $tipo),
                'numero_documento' => (string) $numero,
                'nombres' => (string) $nombres,
                'apellidos' => (string) $apellidos,
                'email' => mb_strtolower((string) $email),
                'celular' => $celular !== null && $celular !== '' ? (string) $celular : null,
                'username' => (string) $username,
            ];
            $esDni = $datos['tipo_documento'] === 'DNI';
            $validador = Validator::make($datos, [
                'tipo_documento' => ['required', 'in:'.implode(',', self::TIPOS_DOCUMENTO)],
                'numero_documento' => $esDni ? ['required', 'digits:8'] : ['required', 'string', 'min:6', 'max:20', 'regex:/^[A-Za-z0-9]+$/'],
                'nombres' => ['required', 'string', 'max:100'],
                'apellidos' => ['required', 'string', 'max:150'],
                'email' => ['required', 'email', 'max:150'],
                'celular' => ['nullable', 'string', 'max:20', 'regex:/^[0-9 +()-]+$/'],
                'username' => ['required', 'string', 'min:4', 'max:50', 'regex:/^[A-Za-z0-9._-]+$/'],
            ], [
                'tipo_documento.in' => 'el tipo de documento debe ser DNI, CE o PASAPORTE',
                'numero_documento.digits' => 'el DNI debe tener 8 dígitos',
                'numero_documento.regex' => 'el número de documento solo puede tener letras y números',
                'username.regex' => 'el usuario solo puede tener letras, números, punto, guion y guion bajo',
                'celular.regex' => 'el celular solo puede tener números y + ( ) -',
                'required' => 'falta :attribute',
                'email' => 'el correo no es válido',
                'max' => ':attribute es demasiado largo',
                'min' => ':attribute es demasiado corto',
            ], [
                'tipo_documento' => 'el tipo de documento', 'numero_documento' => 'el número de documento', 'nombres' => 'los nombres',
                'apellidos' => 'los apellidos', 'email' => 'el correo', 'username' => 'el usuario', 'celular' => 'el celular',
            ]);
            $errores = $validador->errors()->all();

            // Perfiles: por su nombre visible o su codigo (sin distinguir mayusculas ni tildes).
            $rolesFila = [];
            foreach (array_filter(array_map('trim', explode(',', (string) $perfiles))) as $nombrePerfil) {
                $rol = $roles->first(fn ($r) => self::igual($r->nombre_visible, $nombrePerfil) || self::igual($r->slug, $nombrePerfil));
                $rol ? $rolesFila[$rol->id] = $rol->nombre_visible : $errores[] = 'el perfil "'.$nombrePerfil.'" no existe (vea la hoja Listas)';
            }
            if (! $rolesFila && trim((string) $perfiles) === '') {
                $errores[] = 'falta al menos un perfil';
            }
            $areaId = null;
            if ($area !== null && $area !== '') {
                $areaId = $areas->first(fn ($id, $nombre) => self::igual($nombre, (string) $area));
                if (! $areaId) {
                    $errores[] = 'el área "'.$area.'" no existe (vea la hoja Listas)';
                }
            }

            // Duplicados en el sistema (tambien en la Papelera) y dentro del mismo archivo.
            if (! $validador->errors()->hasAny(['tipo_documento', 'numero_documento'])) {
                $errores = [...$errores, ...self::duplicado(['tipo_documento' => $datos['tipo_documento'], 'numero_documento' => $datos['numero_documento']], 'el documento')];
                $clave = $datos['tipo_documento'].$datos['numero_documento'];
                isset($vistos['documento'][$clave]) ? $errores[] = 'el documento se repite en la fila '.$vistos['documento'][$clave] : $vistos['documento'][$clave] = $indice + 1;
            }
            if (! $validador->errors()->has('email')) {
                $errores = [...$errores, ...self::duplicado(['email' => $datos['email']], 'el correo')];
                isset($vistos['email'][$datos['email']]) ? $errores[] = 'el correo se repite en la fila '.$vistos['email'][$datos['email']] : $vistos['email'][$datos['email']] = $indice + 1;
            }
            if (! $validador->errors()->has('username')) {
                $errores = [...$errores, ...self::duplicado(['username' => $datos['username']], 'el usuario')];
                $u = mb_strtolower($datos['username']);
                isset($vistos['username'][$u]) ? $errores[] = 'el usuario se repite en la fila '.$vistos['username'][$u] : $vistos['username'][$u] = $indice + 1;
            }

            $resultado[] = [
                'fila' => $indice + 1,
                'datos' => [...$datos, 'roles' => array_keys($rolesFila), 'perfiles' => array_values($rolesFila), 'area_id' => $areaId, 'area' => $areaId ? (string) $area : null],
                'errores' => array_values(array_unique($errores)),
            ];
        }

        return [
            'filas' => $resultado,
            'validas' => collect($resultado)->filter(fn ($f) => ! $f['errores'])->count(),
            'con_errores' => collect($resultado)->filter(fn ($f) => (bool) $f['errores'])->count(),
        ];
    }

    /**
     * Crea los usuarios de las filas validas. Devuelve las credenciales para mostrarlas una sola vez.
     *
     * @return array<int, array{fila: int, nombre: string, usuario: string, email: string, password_temporal: string, por_correo: bool}>
     */
    public static function importar(array $filas, User $actual): array
    {
        $creados = [];
        DB::transaction(function () use ($filas, &$creados) {
            foreach ($filas as $fila) {
                $d = $fila['datos'];
                $password = UsuarioController::passwordTemporal();
                $usuario = User::create([
                    ...collect($d)->only(['tipo_documento', 'numero_documento', 'nombres', 'apellidos', 'email', 'celular', 'username'])->all(),
                    'estado' => 'activo',
                    'password' => $password,
                    'es_superadmin' => false,
                    'debe_cambiar_password' => true,
                ]);
                RelacionLogica::sincronizar($usuario->roles(), $d['roles']);
                if ($d['area_id']) {
                    PerfilesUsuario::guardar($usuario, [
                        'perfil_jefe' => ['area_id' => $d['area_id']],
                        'perfil_consultor' => ['area_id' => $d['area_id']],
                    ]);
                }
                $creados[] = ['usuario' => $usuario, 'fila' => $fila['fila'], 'password' => $password];
            }
        });

        Actividad::registrar('usuarios', 'importar', 'Importó '.count($creados).' usuario(s) desde Excel', null, null, [
            'usuarios' => collect($creados)->map(fn ($c) => $c['usuario']->username)->implode(', '),
        ]);

        // Correo de bienvenida con la contrasena temporal, si la plantilla esta activa (se envia despues de guardar).
        $correoActivo = PlantillaCorreoService::activa('bienvenida_usuario');

        return collect($creados)->map(function ($c) use ($correoActivo) {
            $u = $c['usuario'];
            $porCorreo = $correoActivo && PlantillaCorreoService::enviar(['email' => $u->email, 'nombre' => $u->nombre_completo], 'bienvenida_usuario', [
                '{nombres}' => $u->nombres,
                '{apellidos}' => $u->apellidos,
                '{usuario}' => $u->username,
                '{password_temporal}' => $c['password'],
                '{enlace_login}' => rtrim((string) config('app.frontend_url'), '/').'/login',
            ]);

            return [
                'fila' => $c['fila'],
                'nombre' => $u->nombre_completo,
                'usuario' => $u->username,
                'email' => $u->email,
                'password_temporal' => $c['password'],
                'por_correo' => (bool) $porCorreo,
            ];
        })->values()->all();
    }

    private static function roles()
    {
        return Rol::whereIn('slug', self::PERFILES)->where('activo', true)->orderBy('orden')->get();
    }

    /** [nombre del area => id] de los elementos activos del catalogo de areas. */
    private static function areas()
    {
        $catalogo = Catalogo::where('codigo', 'areas')->first();

        return $catalogo ? $catalogo->items()->where('activo', true)->orderBy('orden')->pluck('id', 'nombre') : collect();
    }

    /** Mensaje si ya existe un usuario con ese dato (activo o en la Papelera). */
    private static function duplicado(array $condiciones, string $dato): array
    {
        $existente = User::withTrashed()->where($condiciones)->first();
        if (! $existente) {
            return [];
        }

        return [$existente->trashed()
            ? $dato.' ya pertenece a un usuario que está en la Papelera (restáurelo en lugar de importarlo)'
            : $dato.' ya está registrado'];
    }

    private static function igual(string $a, string $b): bool
    {
        return Str::lower(Str::ascii(trim($a))) === Str::lower(Str::ascii(trim($b)));
    }
}
