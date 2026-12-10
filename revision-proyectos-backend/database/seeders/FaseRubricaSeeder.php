<?php

namespace Database\Seeders;

use App\Models\Catalogo;
use App\Models\CatalogoItem;
use App\Models\Fase;
use App\Models\FaseEntregableBase;
use App\Models\Rubrica;
use App\Models\RubricaCriterio;
use App\Models\RubricaNivel;
use App\Models\TipoProyecto;
use Illuminate\Database\Seeder;

/**
 * Tipos de proyecto con su plantilla de fases y entregables obligatorios,
 * y la rubrica institucional. Repetible: no pisa lo editado.
 */
class FaseRubricaSeeder extends Seeder
{
    /** nombre => [orden, descripcion, [orden => [nombre, peso, descripcion, [[entregable, tipo]]]]] */
    public const TIPOS = [
        'Investigación-acción' => [1, 'Diagnóstico, plan de acción, implementación y evaluación con la entidad', [
            1 => ['Inicio', 10, 'Acuerdo con la entidad y plan de trabajo', [['Acta de inicio', 'Acta'], ['Plan de trabajo', 'Informe']]],
            2 => ['Diagnóstico', 20, 'Levantamiento de la situación inicial', [['Informe de diagnóstico', 'Informe']]],
            3 => ['Plan de acción', 20, 'Diseño de la intervención', [['Plan de acción', 'Informe']]],
            4 => ['Implementación', 35, 'Ejecución de las acciones', [['Informe parcial', 'Informe'], ['Evidencias de implementación', 'Evidencia']]],
            5 => ['Evaluación / Término', 15, 'Medición final y cierre', [['Informe final', 'Informe'], ['Acta de cierre', 'Acta']]],
        ]],
        'Desarrollo tecnológico' => [2, 'Diseño, desarrollo, validación y transferencia de un prototipo o solución', [
            1 => ['Diagnóstico y planificación', 10, 'Necesidad de la entidad y plan de trabajo', [['Acta de inicio', 'Acta'], ['Plan de trabajo', 'Informe']]],
            2 => ['Diseño conceptual', 15, 'Requisitos y diseño de la solución', [['Documento de diseño', 'Informe']]],
            3 => ['Desarrollo del prototipo', 25, 'Construcción del prototipo', [['Informe de desarrollo', 'Informe'], ['Prototipo', 'Evidencia']]],
            4 => ['Validación y pruebas', 25, 'Pruebas en condiciones reales', [['Informe de pruebas', 'Informe']]],
            5 => ['Transferencia', 15, 'Entrega de la solución a la entidad', [['Manual o guía de uso', 'Informe'], ['Acta de transferencia', 'Acta']]],
            6 => ['Cierre', 10, 'Resultados finales y cierre', [['Informe final', 'Informe'], ['Acta de cierre', 'Acta']]],
        ]],
    ];

    /** Entregable de la primera fase que se agrega solo con el modulo etica y personas involucradas. */
    public const ENTREGABLE_ETICA = ['Aprobación del comité de ética', 'Acta'];

    public const CRITERIOS = [
        ['Pertinencia metodológica', 'El método responde al problema y a la fase', 30],
        ['Calidad de la evidencia', 'Datos completos, verificables y ordenados', 25],
        ['Cumplimiento del cronograma', 'Entregas dentro del plazo aprobado', 20],
        ['Análisis y conclusiones', 'Interpretación sustentada y aplicable', 25],
    ];

    public const NIVELES = [['Inicio', 0, 10], ['En proceso', 11, 13], ['Logrado', 14, 17], ['Destacado', 18, 20]];

    public function run(): void
    {
        $catalogo = Catalogo::where('codigo', 'tipos_entregable')->value('id');
        $tipoItem = fn (string $nombre) => CatalogoItem::where('catalogo_id', $catalogo)->where('nombre', $nombre)->value('id');

        foreach (self::TIPOS as $nombreTipo => [$ordenTipo, $descripcionTipo, $fases]) {
            $tipo = TipoProyecto::withTrashed()->firstOrCreate(['nombre' => $nombreTipo],
                ['descripcion' => $descripcionTipo, 'activo' => true, 'orden' => $ordenTipo]);

            foreach ($fases as $orden => [$nombre, $peso, $descripcion, $entregables]) {
                $fase = Fase::firstOrCreate(['tipo_proyecto_id' => $tipo->id, 'orden' => $orden],
                    ['nombre' => $nombre, 'peso' => $peso, 'descripcion' => $descripcion]);

                // Igual que el SQL: se cargan si la fase no tiene ninguno (incluidos los de la Papelera).
                if (! FaseEntregableBase::withTrashed()->where('fase_id', $fase->id)->exists()) {
                    foreach ($entregables as $i => [$entregable, $tipoEntregable]) {
                        FaseEntregableBase::create([
                            'fase_id' => $fase->id,
                            'nombre' => $entregable,
                            'tipo_entregable_id' => $tipoItem($tipoEntregable),
                            'obligatorio' => true,
                            'orden' => $i + 1,
                        ]);
                    }
                }

                // El de etica va en la primera fase de cada tipo, si aun no esta.
                [$etica, $tipoEtica] = self::ENTREGABLE_ETICA;
                if ($orden === 1 && ! FaseEntregableBase::withTrashed()->where('fase_id', $fase->id)->where('nombre', $etica)->exists()) {
                    FaseEntregableBase::create([
                        'fase_id' => $fase->id,
                        'nombre' => $etica,
                        'tipo_entregable_id' => $tipoItem($tipoEtica),
                        'obligatorio' => true,
                        'solo_si_etica' => true,
                        'orden' => 99,
                    ]);
                }
            }
        }

        $rubrica = Rubrica::withTrashed()->firstOrCreate(['nombre' => 'Rúbrica institucional'], [
            'descripcion' => 'Rúbrica institucional de investigación aplicada',
            'escala_min' => 0,
            'escala_max' => 20,
            'es_predeterminada' => true,
            'activo' => true,
        ]);

        if ($rubrica->wasRecentlyCreated) {
            foreach (self::CRITERIOS as $i => [$nombre, $descripcion, $peso]) {
                RubricaCriterio::create(['rubrica_id' => $rubrica->id, 'nombre' => $nombre, 'descripcion' => $descripcion, 'peso' => $peso, 'orden' => $i + 1]);
            }
            foreach (self::NIVELES as $i => [$nombre, $min, $max]) {
                RubricaNivel::create(['rubrica_id' => $rubrica->id, 'nombre' => $nombre, 'nota_min' => $min, 'nota_max' => $max, 'orden' => $i + 1]);
            }
        }
    }
}
