<?php

namespace App\Imports;

use Maatwebsite\Excel\Concerns\ToArray;

/** Lee un Excel tal cual (filas y celdas) para validarlo despues. */
class LecturaExcel implements ToArray
{
    public function array(array $array): void
    {
        // Sin proceso: Excel::toArray() devuelve las filas.
    }
}
