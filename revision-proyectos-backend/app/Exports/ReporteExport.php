<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithStrictNullComparison;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Shared\Date;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\NumberFormat;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

/**
 * Hoja de Excel de un reporte: titulo, filtros, encabezados en negrita y
 * filas con fechas y numeros como valores reales (se pueden ordenar y sumar).
 * Comparacion estricta de nulos: sin ella, un 0 (avance 0 %) se escribe como celda vacia.
 */
class ReporteExport implements FromArray, ShouldAutoSize, WithStrictNullComparison, WithStyles, WithTitle
{
    private const FILA_ENCABEZADO = 4;

    public function __construct(private array $reporte, private string $filtros, private string $generado, private string $color = '1D4F91')
    {
    }

    public function title(): string
    {
        return mb_substr(preg_replace('/[\\\\\/?*\[\]:]/', ' ', $this->reporte['titulo']), 0, 31);
    }

    public function array(): array
    {
        $columnas = $this->reporte['columnas'];
        $filas = [
            [$this->reporte['titulo']],
            [$this->filtros.' · Generado el '.$this->generado],
            // Fila separadora con una celda vacia: una fila [] se descarta y los encabezados
            // y datos subirian una fila respecto de FILA_ENCABEZADO.
            [''],
            array_map(fn ($c) => $c[1], $columnas),
        ];
        foreach ($this->reporte['filas'] as $fila) {
            $filas[] = array_map(function ($c) use ($fila) {
                $valor = $fila[$c[0]] ?? null;
                if ($valor === null || $valor === '') {
                    return null;
                }

                return match ($c[2]) {
                    'fecha' => Date::PHPToExcel(new \DateTime($valor)),
                    'porcentaje' => (float) $valor / 100,
                    'numero' => is_numeric($valor) ? $valor + 0 : $valor,
                    default => (string) $valor,
                };
            }, $columnas);
        }

        return $filas;
    }

    public function styles(Worksheet $hoja): array
    {
        $ultima = Coordinate::stringFromColumnIndex(max(1, count($this->reporte['columnas'])));
        $hoja->getStyle('A1')->getFont()->setBold(true)->setSize(13);
        $hoja->getStyle('A2')->getFont()->setItalic(true)->getColor()->setRGB('64748B');
        $hoja->getStyle('A'.self::FILA_ENCABEZADO.':'.$ultima.self::FILA_ENCABEZADO)->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => $this->color]],
        ]);
        $hoja->freezePane('A'.(self::FILA_ENCABEZADO + 1));

        $total = count($this->reporte['filas']);
        if ($total) {
            foreach ($this->reporte['columnas'] as $i => $c) {
                $letra = Coordinate::stringFromColumnIndex($i + 1);
                $rango = $letra.(self::FILA_ENCABEZADO + 1).':'.$letra.(self::FILA_ENCABEZADO + $total);
                $formato = match ($c[2]) {
                    'fecha' => 'dd/mm/yyyy',
                    'porcentaje' => '0.0%',
                    'numero' => '#,##0.##',
                    default => null,
                };
                if ($formato) {
                    $hoja->getStyle($rango)->getNumberFormat()->setFormatCode($formato);
                } else {
                    $hoja->getStyle($rango)->getNumberFormat()->setFormatCode(NumberFormat::FORMAT_TEXT);
                }
            }
        }

        return [];
    }
}
