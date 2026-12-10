<?php

namespace Database\Seeders;

use App\Models\Catalogo;
use App\Models\CatalogoItem;
use Illuminate\Database\Seeder;

class CatalogoSeeder extends Seeder
{
    /** codigo => [nombre, descripcion, [elementos iniciales]] */
    public const CATALOGOS = [
        'tipos_entidad' => ['Tipos de entidad', 'Clasificación de las entidades con las que se trabaja', [
            'Empresa privada', 'Entidad gubernamental', 'Institución educativa', 'ONG', 'Otro',
        ]],
        'sectores' => ['Sectores', 'Sector económico o actividad de la entidad', [
            'Agroindustria', 'Gestión pública', 'Salud', 'Educación', 'Manufactura', 'Medio ambiente', 'Servicios',
        ]],
        'categorias_proyecto' => ['Categorías de proyecto', 'Clasificación temática de los proyectos', [
            'Agroindustria', 'Gestión pública', 'Salud', 'Educación', 'Manufactura', 'Medio ambiente',
        ]],
        'areas' => ['Áreas', 'Áreas de conocimiento de jefes y consultores', [
            'Ingeniería y Tecnología', 'Ciencias de la Salud', 'Ciencias Sociales', 'Educación',
        ]],
        'temas' => ['Temas de dominio', 'Temas que domina un jefe; sirven para sugerirlo en un proyecto', [
            'Investigación-acción', 'Riego tecnificado', 'Gestión hospitalaria', 'Analítica educativa', 'Mejora de procesos', 'Estadística',
        ]],
        'tipos_centro_estudios' => ['Tipos de centro de estudios', 'Para el perfil de los consultores', [
            'Universidad', 'Instituto', 'Otro',
        ]],
        'tipos_entregable' => ['Tipos de entregable', 'Clasificación de los entregables de cada fase', [
            'Informe', 'Evidencia', 'Base de datos', 'Acta', 'Presentación',
        ]],
        'tipos_documento' => ['Tipos de documento', 'Documentos generales de un proyecto', [
            'Convenio', 'Términos de referencia', 'Plan de trabajo', 'Anexo',
        ]],
        'tipos_resultado' => ['Tipos de resultado', 'Productos que deja un proyecto (se pueden publicar en el portal)', [
            'Artículo científico', 'Informe técnico', 'Prototipo', 'Software', 'Base de datos', 'Registro o patente', 'Capacitación o transferencia', 'Otro',
        ]],
    ];

    public function run(): void
    {
        $ordenCatalogo = 0;
        foreach (self::CATALOGOS as $codigo => [$nombre, $descripcion, $elementos]) {
            $catalogo = Catalogo::firstOrCreate(['codigo' => $codigo], [
                'nombre' => $nombre,
                'descripcion' => $descripcion,
                'orden' => ++$ordenCatalogo,
            ]);

            foreach ($elementos as $i => $elemento) {
                CatalogoItem::withTrashed()->firstOrCreate(
                    ['catalogo_id' => $catalogo->id, 'nombre' => $elemento],
                    ['orden' => $i + 1, 'activo' => true]
                );
            }
        }
    }
}
