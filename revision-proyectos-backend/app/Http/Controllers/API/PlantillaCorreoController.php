<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\PlantillaCorreo;
use App\Services\Actividad;
use App\Services\CorreoSistema;
use App\Services\PlantillaCorreoService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Throwable;

class PlantillaCorreoController extends Controller
{
    /**
     * Lista todas las plantillas de correo disponibles.
     */
    public function index(): JsonResponse
    {
        // Asegurar que todas las plantillas predeterminadas existan en la BD
        foreach (array_keys(PlantillaCorreo::PREDETERMINADAS) as $codigo) {
            PlantillaCorreo::obtener($codigo);
        }

        $plantillas = PlantillaCorreo::orderBy('categoria')->orderBy('id')->get()
            ->map(fn (PlantillaCorreo $p) => [
                'id' => $p->id,
                'codigo' => $p->codigo,
                'nombre' => $p->nombre,
                'categoria' => $p->categoria,
                'descripcion' => $p->descripcion,
                'asunto' => $p->asunto,
                'variables' => $p->variables ?? [],
                'activo' => (bool) $p->activo,
                'updated_at' => $p->updated_at?->format('Y-m-d H:i:s'),
            ]);

        return response()->json([
            'plantillas' => $plantillas,
            'categorias' => [
                'cuentas' => 'Cuentas y Accesos',
                'general' => 'Notificaciones Generales',
                'proyectos' => 'Proyectos y Equipos',
                'entregables' => 'Entregables y Fases',
                'seguridad' => 'Seguridad y Alertas',
            ],
        ]);
    }

    /**
     * Detalle de una plantilla específica con su vista previa renderizada.
     */
    public function show(string $codigo): JsonResponse
    {
        $plantilla = PlantillaCorreo::obtener($codigo);
        if (! $plantilla) {
            abort(404, 'Plantilla de correo no encontrada.');
        }

        $previa = PlantillaCorreoService::vistaPrevia($plantilla->asunto, $plantilla->contenido_html, $plantilla->codigo);

        return response()->json([
            'plantilla' => [
                'id' => $plantilla->id,
                'codigo' => $plantilla->codigo,
                'nombre' => $plantilla->nombre,
                'categoria' => $plantilla->categoria,
                'descripcion' => $plantilla->descripcion,
                'asunto' => $plantilla->asunto,
                'contenido_html' => $plantilla->contenido_html,
                'variables' => $plantilla->variables ?? [],
                'activo' => (bool) $plantilla->activo,
                'updated_at' => $plantilla->updated_at?->format('Y-m-d H:i:s'),
            ],
            'vista_previa' => $previa,
        ]);
    }

    /**
     * Guarda los cambios visuales y de texto de una plantilla.
     */
    public function update(Request $request, string $codigo): JsonResponse
    {
        $plantilla = PlantillaCorreo::obtener($codigo);
        if (! $plantilla) {
            abort(404, 'Plantilla de correo no encontrada.');
        }

        $datos = $request->validate([
            'asunto' => ['required', 'string', 'max:200'],
            'contenido_html' => ['required', 'string'],
            'activo' => ['required', 'boolean'],
        ], [
            'asunto.required' => 'El asunto del correo es obligatorio.',
            'contenido_html.required' => 'El contenido del correo no puede estar vacío.',
        ]);
        if (! $datos['activo'] && in_array($plantilla->codigo, PlantillaCorreo::OBLIGATORIAS, true)) {
            abort(422, 'Este correo no se puede desactivar: sin él nadie podría recuperar el acceso a su cuenta.');
        }

        $antes = [
            'asunto' => $plantilla->asunto,
            'activo' => $plantilla->activo,
        ];

        $plantilla->update([
            'asunto' => $datos['asunto'],
            'contenido_html' => $datos['contenido_html'],
            'activo' => $datos['activo'],
            'updated_by' => $request->user()->id,
        ]);

        $despues = [
            'asunto' => $plantilla->asunto,
            'activo' => $plantilla->activo,
        ];

        Actividad::registrar('correo', 'editar_plantilla', 'Actualizó la plantilla de correo "'.$plantilla->nombre.'"', $plantilla, $antes, $despues);

        $previa = PlantillaCorreoService::vistaPrevia($plantilla->asunto, $plantilla->contenido_html, $plantilla->codigo);

        return response()->json([
            'message' => 'Plantilla de correo actualizada correctamente.',
            'plantilla' => $plantilla,
            'vista_previa' => $previa,
        ]);
    }

    /**
     * Genera la vista previa en tiempo real mientras el usuario escribe en el editor.
     */
    public function vistaPrevia(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'codigo' => ['nullable', 'string'],
            'asunto' => ['required', 'string', 'max:250'],
            'contenido_html' => ['required', 'string'],
        ]);

        $previa = PlantillaCorreoService::vistaPrevia($datos['asunto'], $datos['contenido_html'], $datos['codigo'] ?? null);

        return response()->json($previa);
    }

    /**
     * Envía un correo de prueba con esta plantilla hacia la dirección indicada.
     */
    public function enviarPrueba(Request $request, string $codigo): JsonResponse
    {
        $plantilla = PlantillaCorreo::obtener($codigo);
        if (! $plantilla) {
            abort(404, 'Plantilla de correo no encontrada.');
        }

        $datos = $request->validate([
            'destino' => ['required', 'email', 'max:150'],
            'asunto' => ['nullable', 'string', 'max:200'],
            'contenido_html' => ['nullable', 'string'],
        ], [], ['destino' => 'correo de destino']);

        $asunto = $datos['asunto'] ?? $plantilla->asunto;
        $html = $datos['contenido_html'] ?? $plantilla->contenido_html;

        $previa = PlantillaCorreoService::vistaPrevia($asunto, $html, $codigo);

        CorreoSistema::aplicar();

        try {
            Mail::html($previa['html'], function ($m) use ($datos, $previa, $plantilla) {
                $m->to($datos['destino']);
                $m->subject('[PRUEBA] '.$previa['asunto']);
            });

            Actividad::registrar('correo', 'prueba_plantilla', 'Envió prueba de plantilla "'.$plantilla->nombre.'" a '.$datos['destino']);

            return response()->json([
                'message' => 'Correo de prueba enviado a '.$datos['destino'].'. Revise su bandeja de entrada.',
            ]);
        } catch (Throwable $e) {
            Actividad::registrar('correo', 'prueba_plantilla_error', 'Fallo al enviar prueba de plantilla a '.$datos['destino'], null, null, ['error' => mb_substr($e->getMessage(), 0, 300)]);

            return response()->json([
                'message' => 'No se pudo enviar el correo de prueba: '.$e->getMessage(),
            ], 422);
        }
    }

    /**
     * Restablece la plantilla a su contenido original del sistema.
     */
    public function restablecer(Request $request, string $codigo): JsonResponse
    {
        if (! isset(PlantillaCorreo::PREDETERMINADAS[$codigo])) {
            abort(404, 'No existe configuración predeterminada para esta plantilla.');
        }

        $def = PlantillaCorreo::PREDETERMINADAS[$codigo];
        $plantilla = PlantillaCorreo::obtener($codigo);

        $plantilla->update([
            'asunto' => $def['asunto'],
            'contenido_html' => $def['contenido_html'],
            'variables' => $def['variables'],
            'updated_by' => $request->user()->id,
        ]);

        Actividad::registrar('correo', 'restablecer_plantilla', 'Restableció a valores predeterminados la plantilla "'.$plantilla->nombre.'"', $plantilla);

        $previa = PlantillaCorreoService::vistaPrevia($plantilla->asunto, $plantilla->contenido_html, $plantilla->codigo);

        return response()->json([
            'message' => 'Plantilla restablecida a sus valores originales.',
            'plantilla' => $plantilla,
            'vista_previa' => $previa,
        ]);
    }
}
