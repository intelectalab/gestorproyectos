<?php

use App\Services\Etiquetas;

if (! function_exists('etiqueta')) {
    /**
     * Texto visible de una etiqueta global. Ejemplo: etiqueta('rol.jefe', 'plural').
     */
    function etiqueta(string $clave, string $forma = 'singular', ?string $porDefecto = null): string
    {
        return Etiquetas::texto($clave, $forma, $porDefecto);
    }
}

if (! function_exists('etiqueta_con_articulo')) {
    /**
     * Etiqueta en minusculas con su articulo segun el genero: "el usuario", "la entidad".
     */
    function etiqueta_con_articulo(string $clave): string
    {
        $articulo = Etiquetas::texto($clave, 'genero', 'm') === 'f' ? 'la' : 'el';

        return $articulo.' '.mb_strtolower(Etiquetas::texto($clave));
    }
}
