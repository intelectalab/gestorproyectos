<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Rol;
use App\Services\Configuracion;
use App\Services\Etiquetas;
use App\Services\ModulosOpcionales;
use App\Services\Personalizacion;
use App\Services\PoliticaSeguridad;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Datos que el frontend necesita sin iniciar sesion: institucion, apariencia,
 * etiquetas y los perfiles que se pueden elegir en el login.
 */
class PublicoController extends Controller
{
    public function arranque(): JsonResponse
    {
        $roles = Rol::where('activo', true)->where('visible_login', true)
            ->orderBy('orden')->get()
            ->map(fn ($r) => ['id' => $r->id, 'slug' => $r->slug, 'nombre' => $r->nombre_visible, 'icono' => $r->icono])
            ->values();

        $configuracion = Configuracion::publicas();
        // La ruta interna del logo se reemplaza por su direccion publica.
        $configuracion['institucion.logo'] = ConfiguracionController::urlLogo();
        // Igual con los archivos de la personalizacion que se ven sin sesion.
        foreach (Personalizacion::ARCHIVOS as $tipo => $def) {
            if ($def['publico']) {
                $configuracion[$def['clave']] = Personalizacion::url($tipo);
            }
        }
        // El aviso temporal del login deja de enviarse cuando pasa su fecha de fin (hora de Lima).
        if (! Personalizacion::avisoVigente($configuracion['login.aviso_texto'] ?? null, $configuracion['login.aviso_hasta'] ?? null)) {
            $configuracion['login.aviso_texto'] = null;
            $configuracion['login.aviso_hasta'] = null;
        }
        // Hay politica de privacidad que mostrar en el pie del portal.
        $configuracion['portal.hay_politica'] = (bool) Configuracion::valor('institucion.politica_privacidad');

        return response()->json([
            'configuracion' => $configuracion,
            'etiquetas' => Etiquetas::todas(),
            'etiquetas_version' => Etiquetas::version(),
            'roles_login' => $roles,
            // Requisitos de contrasena para "Restablecer contrasena" (sin sesion).
            'politica_password' => PoliticaSeguridad::requisitos(),
            // Modulos opcionales encendidos: el frontend muestra u oculta sus opciones.
            'modulos' => ModulosOpcionales::estados(),
        ]);
    }

    public function logo(): BinaryFileResponse
    {
        $ruta = Configuracion::valor('institucion.logo');
        if (! $ruta || ! Storage::disk('local')->exists($ruta)) {
            abort(404, 'La institución no tiene logo configurado.');
        }

        return response()->file(Storage::disk('local')->path($ruta), [
            'Cache-Control' => 'public, max-age=86400',
        ]);
    }

    /** Logo para fondo oscuro, favicon o fondo del login (solo los tipos publicos). */
    public function archivo(string $tipo): BinaryFileResponse
    {
        $def = Personalizacion::ARCHIVOS[$tipo] ?? null;
        $ruta = $def && $def['publico'] ? Configuracion::valor($def['clave']) : null;
        if (! $ruta || ! Storage::disk('local')->exists($ruta)) {
            abort(404, 'La institución no tiene ese archivo configurado.');
        }

        return response()->file(Storage::disk('local')->path($ruta), [
            'Cache-Control' => 'public, max-age=86400',
        ]);
    }

    /** Politica de privacidad para la pagina del portal (Ley 29733), sin sesion. */
    public function privacidad(): JsonResponse
    {
        return response()->json([
            'texto' => Configuracion::valor('institucion.politica_privacidad'),
            'version' => Configuracion::valor('institucion.politica_version'),
            'institucion' => Configuracion::valor('institucion.nombre'),
            'correo' => Configuracion::valor('institucion.correo'),
        ]);
    }

    /**
     * Manual de uso en PDF. No va en git (pesa unos 19 MB): en produccion se copia a
     * storage/app/manual; en desarrollo tambien se busca en docs/manual.
     */
    public function manual(): BinaryFileResponse
    {
        foreach ([storage_path('app/manual/MANUAL_DE_USO.pdf'), base_path('../docs/manual/MANUAL_DE_USO.pdf')] as $ruta) {
            if (is_file($ruta)) {
                return response()->download($ruta, 'Manual de uso - Revisión de Proyectos.pdf', ['Content-Type' => 'application/pdf']);
            }
        }

        abort(404, 'El manual de uso todavía no está disponible en el servidor. Comuníquese con el administrador.');
    }
}
