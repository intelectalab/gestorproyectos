<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\Export;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

/**
 * Plantilla para importar el cronograma: hoja "Actividades" (encabezados y
 * ejemplo) y hoja "Listas" con las fases y las personas del equipo.
 */
class PlantillaCronogramaExport implements Export, WithMultipleSheets
{
    public const ENCABEZADOS = ['Fase (1 a 5)', 'Nombre', 'Es hito (Sí/No)', 'Inicio (dd/mm/aaaa)', 'Fin (dd/mm/aaaa)', 'Responsable (usuario o correo)', 'Avance (0 a 100)', 'Descripción'];

    public function __construct(private array $fases, private array $equipo, private array $ejemplo)
    {
    }

    public function sheets(): array
    {
        return [
            new class([self::ENCABEZADOS, $this->ejemplo]) implements FromArray, ShouldAutoSize, WithStyles, WithTitle
            {
                public function __construct(private array $filas) {}

                public function array(): array
                {
                    return $this->filas;
                }

                public function title(): string
                {
                    return 'Actividades';
                }

                public function styles(Worksheet $hoja): array
                {
                    $hoja->getStyle('D:E')->getNumberFormat()->setFormatCode('dd/mm/yyyy');

                    return [1 => ['font' => ['bold' => true]]];
                }
            },
            new class($this->fases, $this->equipo) implements FromArray, ShouldAutoSize, WithStyles, WithTitle
            {
                public function __construct(private array $fases, private array $equipo) {}

                public function array(): array
                {
                    $filas = [['Fase', 'Nombre de la fase', '', 'Usuario', 'Correo', 'Nombre', 'Cargo']];
                    $total = max(count($this->fases), count($this->equipo));
                    for ($i = 0; $i < $total; $i++) {
                        $f = $this->fases[$i] ?? null;
                        $e = $this->equipo[$i] ?? null;
                        $filas[] = [$f['orden'] ?? '', $f['nombre'] ?? '', '', $e['usuario'] ?? '', $e['correo'] ?? '', $e['nombre'] ?? '', $e['cargo'] ?? ''];
                    }

                    return $filas;
                }

                public function title(): string
                {
                    return 'Listas';
                }

                public function styles(Worksheet $hoja): array
                {
                    return [1 => ['font' => ['bold' => true]]];
                }
            },
        ];
    }
}
