<?php

use Illuminate\Support\Facades\Route;

// El backend solo expone la API. La raiz confirma que el servicio esta en linea.
Route::get('/', fn () => response()->json([
    'sistema' => config('app.name'),
    'estado' => 'en línea',
    'api' => url('/api'),
]));
