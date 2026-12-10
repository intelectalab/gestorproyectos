<?php

namespace App\Services;

use App\Models\Proyecto;
use App\Models\ProyectoDocumento;
use Illuminate\Validation\ValidationException;

/**
 * Documentos que exige el paso a "En ejecucion": acuerdo de confidencialidad,
 * acta de propiedad intelectual y, si el modulo de etica esta activo y el
 * proyecto involucra personas, la constancia del comite de etica.
 * Se puede desactivar en Configuracion > Proyectos.
 */
class DocumentosObligatorios
{
    public static function exigidos(): bool
    {
        return (bool) Configuracion::valor('proyectos.exigir_documentos_ejecucion', true);
    }

    /** Claves que aplican al proyecto (aunque la exigencia este apagada, se muestran como referencia). */
    public static function aplicables(bool $involucraPersonas): array
    {
        $claves = ['confidencialidad', 'propiedad_intelectual'];
        if ($involucraPersonas && ModulosOpcionales::activo('etica')) {
            $claves[] = 'etica';
        }

        return $claves;
    }

    /** @return array<int, array{clave: string, nombre: string, documento_id: ?int}> */
    public static function estado(Proyecto $proyecto): array
    {
        $subidos = $proyecto->documentos()->whereNotNull('obligatorio_tipo')->pluck('id', 'obligatorio_tipo');

        return array_map(fn ($clave) => [
            'clave' => $clave,
            'nombre' => ProyectoDocumento::OBLIGATORIOS[$clave],
            'documento_id' => $subidos[$clave] ?? null,
        ], self::aplicables((bool) $proyecto->involucra_personas));
    }

    /**
     * Aborta la activacion si faltan documentos. Un proyecto nuevo aun no los tiene:
     * se guarda como borrador, se suben y luego se activa.
     */
    public static function exigir(?Proyecto $proyecto, bool $involucraPersonas): void
    {
        if (! self::exigidos()) {
            return;
        }

        $subidos = $proyecto ? $proyecto->documentos()->whereNotNull('obligatorio_tipo')->pluck('obligatorio_tipo')->all() : [];
        $faltan = array_values(array_diff(self::aplicables($involucraPersonas), $subidos));
        if (! $faltan) {
            return;
        }

        $nombres = implode(', ', array_map(fn ($c) => ProyectoDocumento::OBLIGATORIOS[$c], $faltan));
        throw ValidationException::withMessages(['documentos' => $proyecto
            ? "Para pasar a \"En ejecución\" falta subir: {$nombres}. Súbalos en la pestaña Documentos."
            : "Para pasar a \"En ejecución\" se necesitan estos documentos: {$nombres}. Guarde el proyecto como borrador, súbalos en la pestaña Documentos y luego actívelo."]);
    }
}
