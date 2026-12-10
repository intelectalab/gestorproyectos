<?php

use App\Models\Archivo;
use App\Services\AvanceProyecto;
use App\Services\AvisosVencimiento;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Storage;

/*
| El avance planificado cambia con el paso de los dias y un entregable puede
| vencer sin que nadie toque el proyecto: por eso el semaforo se recalcula
| cada madrugada. En el servidor basta con el cron de Laravel:
|   * * * * * cd /ruta/backend && php artisan schedule:run >> /dev/null 2>&1
*/
Artisan::command('proyectos:recalcular-avance', function () {
    $total = AvanceProyecto::recalcularEnEjecucion();
    $this->info("Avance y semáforo recalculados en {$total} proyecto(s) en ejecución.");
})->purpose('Recalcula el avance y el semáforo de los proyectos en ejecución');

Schedule::command('proyectos:recalcular-avance')->dailyAt('00:10')->timezone('America/Lima');

// Avisos de entregables obligatorios por vencer o vencidos (una vez por entregable y fecha limite).
Artisan::command('notificaciones:vencimientos', function () {
    $t = AvisosVencimiento::ejecutar();
    $this->info("Avisos enviados: {$t['por_vencer']} por vencer y {$t['vencidos']} de vencidos.");
})->purpose('Avisa los entregables obligatorios por vencer o vencidos');

Schedule::command('notificaciones:vencimientos')->dailyAt('07:00')->timezone('America/Lima');

// Huella sha256 de los archivos subidos antes de la Etapa 11 (se ejecuta una vez al actualizar).
Artisan::command('archivos:calcular-hash', function () {
    $calculados = 0;
    $faltan = 0;
    Archivo::withTrashed()->whereNull('sha256')->chunkById(200, function ($archivos) use (&$calculados, &$faltan) {
        foreach ($archivos as $archivo) {
            if (! Storage::disk('local')->exists($archivo->ruta)) {
                $faltan++;

                continue;
            }
            $archivo->forceFill(['sha256' => hash_file('sha256', Storage::disk('local')->path($archivo->ruta))])->saveQuietly();
            $calculados++;
        }
    });
    $this->info("Huella calculada en {$calculados} archivo(s).".($faltan ? " {$faltan} ya no están en el servidor." : ''));
})->purpose('Calcula la huella sha256 de los archivos que aún no la tienen');
