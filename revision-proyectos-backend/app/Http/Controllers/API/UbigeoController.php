<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Departamento;
use App\Models\Distrito;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

/**
 * Ubigeo INEI para los selectores. Son datos fijos: se guardan en cache.
 */
class UbigeoController extends Controller
{
    public function distritos(): JsonResponse
    {
        $distritos = Cache::rememberForever('ubigeo.distritos', function () {
            return Distrito::with(['provincia:id,nombre', 'departamento:id,nombre'])
                ->orderBy('departamento_id')->orderBy('provincia_id')->orderBy('nombre')
                ->get()
                ->map(fn ($d) => [
                    'id' => $d->id,
                    'distrito' => $d->nombre,
                    'provincia' => $d->provincia->nombre,
                    'departamento' => $d->departamento->nombre,
                ])
                ->all();
        });

        return response()->json($distritos);
    }

    public function departamentos(): JsonResponse
    {
        return response()->json(Departamento::orderBy('nombre')->get(['id', 'nombre']));
    }
}
