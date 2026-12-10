<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\Export;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithColumnFormatting;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use PhpOffice\PhpSpreadsheet\Style\NumberFormat;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

/**
 * Plantilla para importar usuarios: hoja "Usuarios" (encabezados y una fila de ejemplo)
 * y hoja "Listas" con los tipos de documento, perfiles y areas validos.
 */
class PlantillaUsuariosExport implements Export, WithMultipleSheets
{
    public const ENCABEZADOS = [
        'Tipo de documento (DNI, CE o PASAPORTE)', 'Número de documento', 'Nombres', 'Apellidos', 'Correo', 'Celular',
        'Usuario (para ingresar)', 'Perfiles (separados por coma)', 'Área (opcional)',
    ];

    public function __construct(private array $perfiles, private array $areas)
    {
    }

    public function sheets(): array
    {
        $ejemplo = ['DNI', '12345678', 'Ejemplo: Ana María', 'Quispe Rojas', 'ana.quispe@institucion.edu.pe', '987654321', 'aquispe',
            implode(', ', array_slice($this->perfiles, 0, 1)), $this->areas[0] ?? ''];

        return [
            new class([self::ENCABEZADOS, $ejemplo]) implements FromArray, ShouldAutoSize, WithColumnFormatting, WithStyles, WithTitle
            {
                public function __construct(private array $filas) {}

                public function array(): array
                {
                    return $this->filas;
                }

                public function title(): string
                {
                    return 'Usuarios';
                }

                /** Documento y celular como texto: Excel no les quita los ceros a la izquierda. */
                public function columnFormats(): array
                {
                    return ['B' => NumberFormat::FORMAT_TEXT, 'F' => NumberFormat::FORMAT_TEXT];
                }

                public function styles(Worksheet $hoja): array
                {
                    return [1 => ['font' => ['bold' => true]]];
                }
            },
            new class($this->perfiles, $this->areas) implements FromArray, ShouldAutoSize, WithStyles, WithTitle
            {
                public function __construct(private array $perfiles, private array $areas) {}

                public function array(): array
                {
                    $tipos = ['DNI', 'CE', 'PASAPORTE'];
                    $filas = [['Tipo de documento', '', 'Perfil', '', 'Área']];
                    $total = max(count($tipos), count($this->perfiles), count($this->areas));
                    for ($i = 0; $i < $total; $i++) {
                        $filas[] = [$tipos[$i] ?? '', '', $this->perfiles[$i] ?? '', '', $this->areas[$i] ?? ''];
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
