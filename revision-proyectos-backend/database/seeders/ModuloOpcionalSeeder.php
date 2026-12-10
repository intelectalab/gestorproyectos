<?php

namespace Database\Seeders;

use App\Models\ModuloOpcional;
use App\Services\ModulosOpcionales;
use Illuminate\Database\Seeder;

/** Modulos opcionales: empiezan apagados; el administrador los enciende en Configuracion. */
class ModuloOpcionalSeeder extends Seeder
{
    /** [clave, nombre, descripcion] */
    public const MODULOS = [
        ['contraparte', 'Contraparte', 'Usuarios de la entidad: ven sus proyectos y dan conformidad a entregables, resultados y cierre'],
        ['etica', 'Ética', 'Proyectos que involucran personas: entregables y documentos de ética obligatorios'],
        ['trl', 'TRL', 'Nivel de madurez tecnológica (1 a 9): inicial, meta y actual del proyecto'],
        ['visitas', 'Visitas de campo', 'Actas de visitas programadas o sin aviso, con fotos'],
        ['ctivitae', 'CTI Vitae y ORCID', 'Enlace a CTI Vitae y código ORCID en el perfil de jefes y consultores'],
    ];

    public function run(): void
    {
        foreach (self::MODULOS as $i => [$clave, $nombre, $descripcion]) {
            ModuloOpcional::firstOrCreate(['clave' => $clave], [
                'nombre' => $nombre,
                'descripcion' => $descripcion,
                'activo' => false,
                'orden' => $i + 1,
            ]);
        }

        ModulosOpcionales::limpiar();
    }
}
