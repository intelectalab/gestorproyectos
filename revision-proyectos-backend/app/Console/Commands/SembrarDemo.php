<?php

namespace App\Console\Commands;

use App\Models\Archivo;
use App\Models\Proyecto;
use App\Services\AvanceProyecto;
use App\Services\AvisosVencimiento;
use App\Services\Configuracion;
use App\Services\Demo\SembradorDemo;
use App\Services\ModulosOpcionales;
use Closure;
use Illuminate\Console\Command;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Mail\Events\MessageSending;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * Datos de demostracion para capacitacion (F24): EGGP con 1 administrador, 3 jefes,
 * 6 consultores, 5 entidades y 6 proyectos en estados variados.
 *
 * Todo pasa por la API (peticiones internas al kernel HTTP) con el token de cada persona,
 * en una sola transaccion: si algo falla no queda nada a medias (ni archivos).
 */
class SembrarDemo extends Command
{
    protected $signature = 'demo:sembrar
        {--password=Demo.2026x : Contraseña común de los usuarios de demostración}
        {--con-contraparte : Enciende el módulo Contraparte y crea la cuenta de la entidad}
        {--con-visitas : Enciende el módulo Visitas de campo y registra una visita}
        {--forzar : Siembra aunque ya existan proyectos (nunca borra nada)}
        {--force : En producción, no pide confirmación}';

    protected $description = 'Crea datos de demostración (EGGP) para capacitación en una instalación nueva';

    public function handle(Kernel $kernel): int
    {
        $proyectos = Proyecto::withTrashed()->count();
        if ($proyectos > 0 && ! $this->option('forzar')) {
            $this->error("Ya existen {$proyectos} proyecto(s) (incluida la Papelera). La demostración es para una instalación nueva.");
            $this->line('Si aun así desea agregarla, use --forzar (no borra nada).');

            return self::FAILURE;
        }
        // En produccion la contrasena por defecto esta escrita en el codigo: hay que dar una propia.
        if (app()->environment('production') && $this->option('password') === 'Demo.2026x') {
            $this->error('En producción indique una contraseña propia para los usuarios de demostración: --password="..." (la de por defecto es pública).');

            return self::FAILURE;
        }
        if (app()->environment('production') && ! $this->option('force')
            && ! $this->confirm('Está en PRODUCCIÓN. ¿Crear los datos y usuarios de demostración?', false)) {
            $this->warn('Cancelado. Para ejecutarlo sin preguntar use --force.');

            return self::FAILURE;
        }

        // Cientos de peticiones y PDF en un solo proceso: 128 MB no alcanzan.
        $limite = ini_get('memory_limit');
        if ($limite !== '-1' && $this->bytes($limite) < 512 * 1048576) {
            ini_set('memory_limit', '512M');
        }

        $password = (string) $this->option('password');
        $inicio = microtime(true);
        $rutas = [];
        $guardiaOriginal = config('auth.defaults.guard');

        // Los correos de esta siembra no salen (son cuentas @demo.local); las notificaciones si quedan en el sistema.
        Event::listen(MessageSending::class, fn () => false);
        // El limite de peticiones por minuto protege de abusos, no es una regla del negocio:
        // la siembra hace cientos de peticiones seguidas con el mismo usuario.
        app()->instance(ThrottleRequests::class, new class
        {
            public function handle($request, Closure $next, ...$parametros)
            {
                return $next($request);
            }
        });
        // Archivos guardados: si la siembra falla se borran del disco.
        Archivo::created(function (Archivo $archivo) use (&$rutas) {
            $rutas[] = $archivo->ruta;
        });
        // Si el proceso muere sin confirmar (por ejemplo, sin memoria), la base revierte sola: se borran tambien los archivos.
        $confirmado = false;
        register_shutdown_function(function () use (&$rutas, &$confirmado) {
            if (! $confirmado) {
                foreach ($rutas as $ruta) {
                    @unlink(Storage::disk('local')->path($ruta));
                }
            }
        });

        $sembrador = new SembradorDemo($kernel, $password, (bool) $this->option('con-contraparte'), (bool) $this->option('con-visitas'),
            fn (string $paso) => $this->line('  · '.$paso.($this->output->isVerbose() ? ' ('.round(memory_get_usage() / 1048576).' MB)' : '')));

        $this->info('Sembrando datos de demostración...');
        DB::beginTransaction();
        try {
            $sembrador->ejecutar();

            // Con el reloj real: avance, semaforo y avisos de vencimiento de hoy.
            AvanceProyecto::recalcularEnEjecucion();
            $avisos = AvisosVencimiento::ejecutar();
            $sembrador->cliente()->cerrarSesiones();
            DB::commit();
            $confirmado = true;
        } catch (Throwable $e) {
            DB::rollBack();
            foreach ($rutas as $ruta) {
                Storage::disk('local')->delete($ruta);
            }
            Configuracion::limpiar();
            ModulosOpcionales::limpiar();
            $this->error('No se creó nada: '.$e->getMessage());

            return self::FAILURE;
        } finally {
            app('auth')->forgetGuards();
            app('auth')->shouldUse($guardiaOriginal);
        }
        Configuracion::limpiar();
        ModulosOpcionales::limpiar();

        $this->newLine();
        $this->info(sprintf('Listo en %.1f s: %d peticiones a la API, %d archivo(s) de ejemplo, avisos de hoy: %d por vencer y %d de vencidos.',
            microtime(true) - $inicio, $sembrador->cliente()->peticiones, count($rutas), $avisos['por_vencer'], $avisos['vencidos']));
        foreach ($sembrador->avisos as $aviso) {
            $this->warn($aviso);
        }

        $this->newLine();
        $this->table(['Usuario', 'Nombre', 'Perfil', 'Correo'], $sembrador->usuariosDemo);
        $this->line("Contraseña de todos: {$password}  (no se pide cambiarla; el sistema pedirá aceptar la política de privacidad al ingresar).");

        $this->newLine();
        $this->table(['Código', 'Proyecto', 'Estado', 'Fase actual', 'Avance', 'Semáforo'],
            Proyecto::with(['fases'])->orderBy('id')->get()->map(fn (Proyecto $p) => [
                $p->codigo, mb_strimwidth($p->titulo, 0, 60, '...'), Proyecto::ESTADOS[$p->estado] ?? $p->estado,
                in_array($p->estado, ['culminado', 'borrador'], true) ? '-' : ($p->faseActual()?->nombre ?? '-'), $p->avance.' %', $p->semaforo,
            ])->all());

        return self::SUCCESS;
    }

    private function bytes(string $valor): int
    {
        $numero = (int) $valor;

        return match (strtolower(substr(trim($valor), -1))) {
            'g' => $numero * 1073741824,
            'm' => $numero * 1048576,
            'k' => $numero * 1024,
            default => $numero,
        };
    }
}
