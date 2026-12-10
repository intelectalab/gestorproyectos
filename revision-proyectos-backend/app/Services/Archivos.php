<?php

namespace App\Services;

use App\Models\Archivo;
use App\Models\ArchivoDescarga;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Guardado y descarga de archivos en el disco privado (storage/app/private).
 * Nunca se sirven por una ruta publica: siempre pasan por un controlador
 * que revisa permisos.
 */
class Archivos
{
    /** Guarda una nueva version del archivo de esa categoria para el dueno. */
    public static function guardar(UploadedFile $archivo, Model $duenio, string $categoria, string $carpeta, ?int $version = null): Archivo
    {
        $extension = strtolower($archivo->getClientOriginalExtension() ?: $archivo->extension());
        // Huella del contenido: permite comprobar que el archivo no cambio.
        $sha256 = hash_file('sha256', $archivo->getRealPath());
        $ruta = $archivo->storeAs($carpeta, Str::uuid().'.'.$extension, 'local');

        $version ??= (int) Archivo::withTrashed()
            ->where('archivable_type', $duenio::class)
            ->where('archivable_id', $duenio->getKey())
            ->where('categoria', $categoria)
            ->max('version') + 1;

        return Archivo::create([
            'archivable_type' => $duenio::class,
            'archivable_id' => $duenio->getKey(),
            'categoria' => $categoria,
            'nombre_original' => mb_substr($archivo->getClientOriginalName(), 0, 255),
            'ruta' => $ruta,
            'extension' => $extension,
            'mime' => $archivo->getMimeType(),
            'tamano' => $archivo->getSize(),
            'sha256' => $sha256,
            'version' => $version,
        ]);
    }

    /** Ultima version vigente de una categoria. */
    public static function vigente(Model $duenio, string $categoria): ?Archivo
    {
        return Archivo::with('autor:id,nombres,apellidos')
            ->where('archivable_type', $duenio::class)
            ->where('archivable_id', $duenio->getKey())
            ->where('categoria', $categoria)
            ->orderByDesc('version')
            ->first();
    }

    /**
     * Descarga con un nombre util, por ejemplo "CV - Ana Quispe Rojas.pdf".
     * Toda descarga queda registrada (quien, cuando y desde que IP).
     */
    public static function descargar(Archivo $archivo, string $nombre): BinaryFileResponse
    {
        if (! Storage::disk('local')->exists($archivo->ruta)) {
            abort(404, 'El archivo ya no se encuentra en el servidor. Pida que lo vuelvan a subir.');
        }

        ArchivoDescarga::create([
            'archivo_id' => $archivo->id,
            'user_id' => auth()->id(),
            'ip' => request()->ip(),
            'agente' => mb_substr((string) request()->userAgent(), 0, 255) ?: null,
        ]);

        $limpio = trim(preg_replace('/[\\\\\/:*?"<>|]+/', ' ', $nombre)).'.'.$archivo->extension;

        return response()->download(Storage::disk('local')->path($archivo->ruta), $limpio);
    }

    /** Mensaje cuando PHP rechaza el archivo por tamano antes de llegar a Laravel. */
    public static function limiteServidor(): string
    {
        return ini_get('upload_max_filesize') ?: '?';
    }
}
