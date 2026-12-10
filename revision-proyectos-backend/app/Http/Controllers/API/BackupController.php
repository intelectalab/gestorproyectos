<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Proyecto;
use App\Models\RegistroActividad;
use App\Models\User;
use App\Services\AccesoProyectos;
use App\Services\Actividad;
use App\Services\Configuracion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;

/**
 * Respaldos de la base de datos y limpieza de cache (Configuracion > Respaldos y mantenimiento).
 *
 * Un respaldo contiene todo (incluidas las cuentas del superadministrador), por eso
 * generarlos, descargarlos y restaurarlos es solo del superadministrador. Limpiar la
 * cache y ver el tamano de la base queda para cualquier administrador.
 *
 * Restaurar no puede ser una transaccion (MySQL confirma cada CREATE y DROP), asi que antes
 * se genera un respaldo de seguridad y, si la restauracion falla, se vuelve a el.
 */
class BackupController extends Controller
{
    /** Dias tras los que se recuerda descargar otra copia completa fuera del servidor. */
    private const RECORDAR_COPIA_DIAS = 7;

    private function rutaCarpeta(): string
    {
        $ruta = storage_path('app/backups');
        if (! File::isDirectory($ruta)) {
            File::makeDirectory($ruta, 0755, true, true);
        }

        return $ruta;
    }

    public function estado(Request $request): JsonResponse
    {
        AccesoProyectos::exigirAdministracion($request->user());
        $esSuperadmin = (bool) $request->user()->es_superadmin;

        $lista = collect($esSuperadmin ? File::files($this->rutaCarpeta()) : [])
            ->filter(fn ($f) => in_array($f->getExtension(), ['gz', 'sql'], true))
            ->map(fn ($f) => [
                'nombre' => $f->getFilename(),
                'tamano' => round($f->getSize() / 1024, 1).' KB',
                'bytes' => $f->getSize(),
                'fecha' => date('d/m/Y H:i', $f->getMTime()),
                'timestamp' => $f->getMTime(),
            ])
            ->sortByDesc('timestamp')
            ->values();

        $dbName = config('database.connections.mysql.database');
        $tablas = DB::selectOne('SELECT COUNT(*) AS total, ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS tamano_mb
            FROM information_schema.TABLES WHERE table_schema = ?', [$dbName]);

        // Ultima copia completa descargada a un equipo (para recordar sacarla del servidor).
        $ultimaCopia = $esSuperadmin
            ? RegistroActividad::where('modulo', 'configuracion')->where('accion', 'copia_completa')->latest('id')->first()
            : null;

        return response()->json([
            'puede_respaldar' => $esSuperadmin,
            'ultima_copia' => $ultimaCopia ? [
                'fecha' => $ultimaCopia->created_at->format('d/m/Y H:i'),
                'dias' => (int) $ultimaCopia->created_at->startOfDay()->diffInDays(now()->startOfDay()),
                'por' => $ultimaCopia->usuario?->nombre_completo,
            ] : null,
            'recordar_copia_dias' => self::RECORDAR_COPIA_DIAS,
            'ultimo' => $lista->first(),
            'lista' => $lista->take(10),
            'tamano_bd' => ($tablas->tamano_mb ?? 0).' MB',
            'tablas_total' => $tablas->total ?? 0,
            'usuarios_total' => User::count(),
            'proyectos_total' => Proyecto::count(),
            'php_version' => PHP_VERSION,
        ]);
    }

    public function respaldar(Request $request): JsonResponse
    {
        $this->soloSuperadministrador($request);
        set_time_limit(0);

        $respaldo = $this->generarRespaldo();
        Actividad::registrar('configuracion', 'crear', 'Generó respaldo manual de la base de datos: '.$respaldo['nombre']);

        return response()->json([
            'message' => 'Respaldo generado exitosamente.',
            'nombre' => $respaldo['nombre'],
            'tamano' => round($respaldo['bytes'] / 1024, 1).' KB',
            'fecha' => date('d/m/Y H:i:s'),
        ]);
    }

    public function descargar(Request $request, string $archivo): BinaryFileResponse
    {
        $this->soloSuperadministrador($request);

        $nombreLimpio = basename($archivo);
        $ruta = $this->rutaCarpeta().'/'.$nombreLimpio;
        if (! preg_match('/\.(sql|sql\.gz)$/', $nombreLimpio) || ! is_file($ruta)) {
            abort(404, 'El archivo de respaldo no existe.');
        }

        return response()->download($ruta, $nombreLimpio, ['Content-Type' => 'application/octet-stream']);
    }

    /**
     * Copia completa para guardar fuera del servidor: un ZIP con un respaldo nuevo de la base
     * y todos los archivos subidos (CV, documentos, adjuntos, fotos, logo). Se descarga al
     * equipo de quien la pide; en el servidor no queda nada (el ZIP temporal se borra al enviarlo).
     */
    public function copiaCompleta(Request $request): BinaryFileResponse
    {
        $this->soloSuperadministrador($request);
        set_time_limit(0);

        if (! class_exists(\ZipArchive::class)) {
            abort(500, 'El servidor no tiene la extensión zip de PHP: no se puede armar la copia completa.');
        }

        $respaldo = $this->generarRespaldo('copia-completa');
        $nombreZip = 'copia-completa-'.config('database.connections.mysql.database').'-'.date('Ymd-His').'.zip';
        // Nombre temporal unico: dos copias pedidas a la vez no se pisan.
        $rutaZip = sys_get_temp_dir().DIRECTORY_SEPARATOR.'rp-'.bin2hex(random_bytes(8)).'-'.$nombreZip;
        // Si el proceso se corta (tiempo maximo, conexion), no quedan archivos sueltos en el servidor.
        register_shutdown_function(function () use ($respaldo, $rutaZip) {
            foreach ([$respaldo['ruta'], $rutaZip] as $temporal) {
                if (is_file($temporal)) {
                    @unlink($temporal);
                }
            }
        });

        $zip = new \ZipArchive;
        if ($zip->open($rutaZip, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
            @unlink($respaldo['ruta']);
            abort(500, 'No se pudo crear el archivo ZIP de la copia completa en la carpeta temporal del servidor.');
        }

        $zip->addFile($respaldo['ruta'], 'base-de-datos/'.$respaldo['nombre']);
        $carpeta = storage_path('app/private');
        $archivos = 0;
        $bytes = 0;
        if (File::isDirectory($carpeta)) {
            foreach (File::allFiles($carpeta) as $archivo) {
                $relativa = str_replace('\\', '/', $archivo->getRelativePathname());
                $zip->addFile($archivo->getRealPath(), 'archivos/storage/app/private/'.$relativa);
                // Ya vienen comprimidos (PDF, imagenes, Office): guardarlos sin recomprimir es mas rapido.
                $zip->setCompressionName('archivos/storage/app/private/'.$relativa, \ZipArchive::CM_STORE);
                $archivos++;
                $bytes += $archivo->getSize();
            }
        }
        $zip->addFromString('LEEME.txt', $this->leemeCopia($respaldo['nombre'], $archivos));

        if (! $zip->close()) {
            @unlink($respaldo['ruta']);
            abort(500, 'No se pudo terminar el archivo ZIP de la copia completa (¿espacio en disco del servidor?).');
        }
        // El respaldo de la base va dentro del ZIP: no se deja otra copia en el servidor.
        @unlink($respaldo['ruta']);

        Actividad::registrar('configuracion', 'copia_completa', 'Descargó la copia completa (base de datos y '
            .$archivos.' archivos, '.round($bytes / 1048576, 1).' MB) a su equipo: '.$nombreZip);

        return response()->download($rutaZip, $nombreZip, ['Content-Type' => 'application/zip'])->deleteFileAfterSend();
    }

    private function leemeCopia(string $nombreSql, int $archivos): string
    {
        return "COPIA COMPLETA - ".config('app.name')."\r\n"
            .'Generada: '.now()->format('d/m/Y H:i')." (hora de Lima)\r\n\r\n"
            ."Contenido:\r\n"
            ."  base-de-datos/{$nombreSql}   respaldo completo de la base de datos\r\n"
            ."  archivos/storage/app/private/   {$archivos} archivos subidos (CV, documentos, adjuntos, fotos, logo)\r\n\r\n"
            ."Restaurar en el servidor:\r\n"
            ."  1. Base de datos: en el sistema, Configuracion > Respaldos y Mantenimiento > Restaurar, subiendo el .sql.gz;\r\n"
            ."     o por consola: gunzip -c {$nombreSql} | mysql -u root -p revision_proyectos\r\n"
            ."  2. Archivos: copiar la carpeta archivos/storage/app/private dentro de revision-proyectos-backend/storage/app/\r\n"
            ."     y devolver el dueno al usuario del sistema (chown -R revision:revision storage/app/private).\r\n\r\n"
            ."Guarde esta copia en un lugar seguro: contiene todos los datos del sistema, incluidas las cuentas.\r\n";
    }

    public function restaurar(Request $request): JsonResponse
    {
        $this->soloSuperadministrador($request);
        set_time_limit(0);

        $request->validate([
            'archivo_sql' => ['required_without:nombre_existente', 'nullable', 'file', 'max:102400'],
            'nombre_existente' => ['nullable', 'string', 'max:200'],
        ], [
            'archivo_sql.required_without' => 'Elija un respaldo del servidor o suba un archivo .sql o .sql.gz.',
            'archivo_sql.max' => 'El archivo de respaldo no puede pesar más de 100 MB.',
        ]);

        if ($request->hasFile('archivo_sql')) {
            $archivo = $request->file('archivo_sql');
            $nombre = $archivo->getClientOriginalName();
            $ruta = $archivo->getRealPath();
        } else {
            $nombre = basename((string) $request->input('nombre_existente'));
            $ruta = $this->rutaCarpeta().'/'.$nombre;
            if (! is_file($ruta)) {
                abort(404, 'El respaldo seleccionado no existe.');
            }
        }
        if (! preg_match('/\.(sql|sql\.gz)$/i', $nombre)) {
            abort(422, 'El archivo debe ser un respaldo .sql o .sql.gz.');
        }

        $sql = $this->leerSql($ruta, str_ends_with(strtolower($nombre), '.gz'));
        // Solo se aceptan respaldos completos de este sistema: evita aplicar un script cualquiera.
        foreach (['migrations', 'users', 'configuraciones', 'proyectos'] as $tabla) {
            if (! preg_match('/CREATE TABLE `'.$tabla.'`/i', $sql)) {
                abort(422, 'El archivo no es un respaldo completo de este sistema (falta la tabla "'.$tabla.'"). No se cambió nada.');
            }
        }

        $tablasAntes = $this->tablas();
        $seguridad = $this->generarRespaldo('antes-de-restaurar');

        try {
            $this->ejecutarSql($sql);
        } catch (Throwable $e) {
            Log::warning('Falló la restauración del respaldo '.$nombre.': '.$this->resumenError($e));
            try {
                $this->ejecutarSql($this->leerSql($seguridad['ruta'], true));
                // Tablas que el archivo fallido alcanzo a crear y que no existian antes.
                foreach (array_diff($this->tablas(), $tablasAntes) as $tabla) {
                    DB::statement('DROP TABLE IF EXISTS `'.$tabla.'`');
                }
            } catch (Throwable $e2) {
                Log::error('No se pudo volver al respaldo de seguridad '.$seguridad['nombre'].': '.$this->resumenError($e2));

                return response()->json(['message' => 'La restauración falló y no se pudo volver al estado anterior. Restaure manualmente el respaldo de seguridad "'
                    .$seguridad['nombre'].'" que quedó en la lista.'], 500);
            }

            return response()->json(['message' => 'No se pudo restaurar el respaldo: '.$this->resumenError($e)
                .' La base de datos volvió al estado anterior (respaldo de seguridad "'.$seguridad['nombre'].'").'], 422);
        }

        Configuracion::limpiar();
        Artisan::call('cache:clear');
        try {
            Actividad::registrar('configuracion', 'editar', 'Restauró la base de datos desde el respaldo "'.$nombre.'" (respaldo de seguridad previo: "'.$seguridad['nombre'].'").');
        } catch (Throwable) {
            // En la base restaurada la sesion o la cuenta actual pueden no existir.
        }

        return response()->json([
            'message' => 'Base de datos restaurada correctamente. Antes se guardó un respaldo de seguridad ("'.$seguridad['nombre'].'"). Inicie sesión nuevamente si el sistema se lo pide.',
            'respaldo_seguridad' => $seguridad['nombre'],
        ]);
    }

    public function limpiarCache(Request $request): JsonResponse
    {
        AccesoProyectos::exigirAdministracion($request->user());

        // Solo la cache de datos y de vistas: config:cache y route:cache son del despliegue (desplegar.sh).
        Artisan::call('cache:clear');
        Artisan::call('view:clear');
        Configuracion::limpiar();

        Actividad::registrar('configuracion', 'editar', 'Limpió la caché general del sistema.');

        return response()->json(['message' => 'Caché del sistema limpiada correctamente (datos y vistas).']);
    }

    private function soloSuperadministrador(Request $request): void
    {
        if (! $request->user()->es_superadmin) {
            abort(403, 'Solo el superadministrador puede generar, descargar o restaurar respaldos: contienen todos los datos del sistema, incluidas las cuentas.');
        }
    }

    /** @return array{nombre: string, ruta: string, bytes: int} */
    private function generarRespaldo(string $etiqueta = ''): array
    {
        $dbName = config('database.connections.mysql.database');
        $nombre = 'respaldo-'.$dbName.'-'.date('Ymd-His').($etiqueta ? '-'.$etiqueta : '').'.sql';
        $ruta = $this->rutaCarpeta().'/'.$nombre;

        if (! $this->volcarConMysqldump($ruta, $dbName)) {
            $this->generarDumpPhp($ruta, $dbName);
        }

        file_put_contents($ruta.'.gz', gzencode(file_get_contents($ruta), 9));
        @unlink($ruta);

        return ['nombre' => $nombre.'.gz', 'ruta' => $ruta.'.gz', 'bytes' => filesize($ruta.'.gz')];
    }

    private function volcarConMysqldump(string $destino, string $dbName): bool
    {
        $mysqldump = $this->buscarMysqldump();
        if (! $mysqldump || ! function_exists('exec')) {
            return false;
        }

        $c = config('database.connections.mysql');
        $credenciales = tempnam(sys_get_temp_dir(), 'mycnf_');
        file_put_contents($credenciales, "[client]\nuser=\"{$c['username']}\"\npassword=\"{$c['password']}\"\nhost=\"".($c['host'] ?? '127.0.0.1')."\"\nport=\"".($c['port'] ?? '3306')."\"\n");

        $cmd = sprintf('"%s" --defaults-extra-file="%s" --single-transaction --routines --triggers --no-tablespaces --default-character-set=utf8mb4 "%s" > "%s"',
            $mysqldump, $credenciales, $dbName, $destino);
        @exec($cmd, $salida, $codigo);
        @unlink($credenciales);

        return $codigo === 0 && is_file($destino) && filesize($destino) > 100;
    }

    private function leerSql(string $ruta, bool $comprimido): string
    {
        $contenido = file_get_contents($ruta);
        $sql = $comprimido ? @gzdecode($contenido) : $contenido;
        if (! $sql) {
            abort(422, 'El archivo de respaldo está vacío o dañado.');
        }

        return $sql;
    }

    private function ejecutarSql(string $sql): void
    {
        DB::unprepared("SET FOREIGN_KEY_CHECKS=0;\n".$sql."\nSET FOREIGN_KEY_CHECKS=1;");
    }

    /** @return string[] */
    private function tablas(): array
    {
        return collect(DB::select('SHOW TABLES'))->map(fn ($t) => array_values((array) $t)[0])->all();
    }

    private function resumenError(Throwable $e): string
    {
        // El mensaje de PDO trae la consulta completa: basta con la primera parte.
        return mb_strimwidth(preg_replace('/\s*\(Connection:.*$/s', '', $e->getMessage()), 0, 220, '...').'.';
    }

    private function buscarMysqldump(): ?string
    {
        if (PHP_OS_FAMILY === 'Windows') {
            foreach (['C:\\xampp\\mysql\\bin\\mysqldump.exe'] as $ruta) {
                if (is_file($ruta)) {
                    return $ruta;
                }
            }

            return null;
        }
        $ruta = trim((string) @exec('command -v mysqldump'));

        return $ruta !== '' ? $ruta : null;
    }

    private function generarDumpPhp(string $destino, string $dbName): void
    {
        $handle = fopen($destino, 'w');
        fwrite($handle, "-- Respaldo de base de datos {$dbName}\n-- Generado: ".date('Y-m-d H:i:s')."\nSET FOREIGN_KEY_CHECKS=0;\n\n");
        $pdo = DB::connection()->getPdo();

        foreach ($this->tablas() as $tabla) {
            $create = DB::selectOne("SHOW CREATE TABLE `{$tabla}`");
            $sqlCreate = $create->{'Create Table'} ?? null;
            if (! $sqlCreate) {
                continue;
            }
            fwrite($handle, "DROP TABLE IF EXISTS `{$tabla}`;\n{$sqlCreate};\n\n");

            // Por bloques para no cargar tablas grandes (historial de actividad) en memoria.
            DB::table($tabla)->orderByRaw('1')->chunk(500, function ($filas) use ($handle, $tabla, $pdo) {
                $valores = $filas->map(fn ($fila) => '('.collect((array) $fila)
                    ->map(fn ($v) => $v === null ? 'NULL' : $pdo->quote((string) $v))->implode(', ').')');
                fwrite($handle, "INSERT INTO `{$tabla}` VALUES ".$valores->implode(",\n").";\n");
            });
        }

        fwrite($handle, "SET FOREIGN_KEY_CHECKS=1;\n");
        fclose($handle);
    }
}
