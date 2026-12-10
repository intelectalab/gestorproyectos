<?php

namespace Database\Seeders;

use App\Models\GrupoModulo;
use App\Models\Modulo;
use App\Models\Rol;
use App\Models\RolModulo;
use Illuminate\Database\Seeder;

class ModuloSeeder extends Seeder
{
    /**
     * nombre del grupo => [icono, orden, [slug, nombre, etiqueta, ruta, icono, orden, solo_superadmin]]
     */
    public const GRUPOS = [
        'General' => ['LayoutGrid', 1, [
            ['panel', 'Panel', 'menu.panel', '/panel', 'LayoutDashboard', 1, false],
            ['proyectos', 'Proyectos', 'menu.proyectos', '/proyectos', 'FolderKanban', 2, false],
            ['entregables', 'Entregables', 'menu.entregables', '/entregables', 'ClipboardCheck', 3, false],
            ['actas', 'Actas de reunión', 'menu.actas', '/actas', 'NotebookPen', 4, false],
            ['reportes', 'Reportes', 'menu.reportes', '/reportes', 'FileBarChart', 5, false],
        ]],
        'Registro' => ['FolderOpen', 2, [
            ['entidades', 'Entidades y contactos', 'menu.entidades', '/entidades', 'Building2', 1, false],
        ]],
        'Administración' => ['Settings', 3, [
            ['usuarios', 'Usuarios', 'menu.usuarios', '/usuarios', 'Users', 1, false],
            ['roles', 'Roles y permisos', 'menu.roles', '/roles', 'KeyRound', 2, false],
            ['etiquetas', 'Etiquetas', 'menu.etiquetas', '/etiquetas', 'Tags', 3, false],
        ]],
        'Configuración' => ['SlidersHorizontal', 4, [
            ['catalogos', 'Catálogos', 'menu.catalogos', '/catalogos', 'ListChecks', 1, false],
            ['configuracion', 'Configuración general', 'menu.configuracion', '/configuracion', 'SlidersHorizontal', 2, false],
            ['correo', 'Correo de envío', 'menu.correo', '/correo-envio', 'Mail', 3, true],
            ['fases', 'Fases y rúbricas', 'menu.fases', '/fases-rubricas', 'Layers', 4, false],
        ]],
        'Seguridad' => ['ShieldCheck', 5, [
            ['actividad', 'Historial de actividad', 'menu.actividad', '/historial-actividad', 'History', 1, false],
            ['papelera', 'Papelera', 'menu.papelera', '/papelera', 'Trash2', 2, false],
            ['seguridad', 'Administrador de seguridad', 'menu.seguridad', '/seguridad', 'ShieldCheck', 3, false],
        ]],
    ];

    public function run(): void
    {
        foreach (self::GRUPOS as $nombreGrupo => [$icono, $orden, $modulos]) {
            // El orden de los grupos se ajusta en cada etapa; el resto no se pisa.
            $grupo = GrupoModulo::withTrashed()->firstOrCreate(['nombre' => $nombreGrupo], ['icono' => $icono, 'orden' => $orden, 'activo' => true]);
            if ($grupo->orden !== $orden) {
                $grupo->update(['orden' => $orden]);
            }

            foreach ($modulos as [$slug, $nombre, $etiqueta, $ruta, $iconoModulo, $ordenModulo, $soloSuperadmin]) {
                Modulo::withTrashed()->firstOrCreate(['slug' => $slug], [
                    'grupo_modulo_id' => $grupo->id,
                    'nombre' => $nombre,
                    'etiqueta_clave' => $etiqueta,
                    'ruta' => $ruta,
                    'icono' => $iconoModulo,
                    'orden' => $ordenModulo,
                    'solo_superadmin' => $soloSuperadmin,
                    'activo' => true,
                ]);
            }
        }

        // Permisos iniciales: el administrador todo; jefe y consultor solo el panel.
        $todos = ['puede_ver' => true, 'puede_crear' => true, 'puede_editar' => true, 'puede_eliminar' => true];
        $soloVer = ['puede_ver' => true, 'puede_crear' => false, 'puede_editar' => false, 'puede_eliminar' => false];

        $administrador = Rol::where('slug', 'administrador')->first();
        foreach (Modulo::all() as $modulo) {
            RolModulo::firstOrCreate(['rol_id' => $administrador->id, 'modulo_id' => $modulo->id], $todos);
        }

        // Jefe y consultor: panel, sus proyectos, entregables y actas (solo lo asignado).
        foreach (Modulo::whereIn('slug', ['panel', 'proyectos', 'entregables', 'actas'])->get() as $modulo) {
            foreach (Rol::whereIn('slug', ['jefe', 'consultor'])->get() as $rol) {
                RolModulo::firstOrCreate(['rol_id' => $rol->id, 'modulo_id' => $modulo->id], $soloVer);
            }
        }

        // Contraparte: su panel y los proyectos de su entidad (solo lectura y conformidades).
        $contraparte = Rol::where('slug', 'contraparte')->first();
        if ($contraparte) {
            foreach (Modulo::whereIn('slug', ['panel', 'proyectos'])->get() as $modulo) {
                RolModulo::firstOrCreate(['rol_id' => $contraparte->id, 'modulo_id' => $modulo->id], $soloVer);
            }
        }

        // Reportes: el jefe ve los de sus proyectos.
        $reportes = Modulo::where('slug', 'reportes')->first();
        $jefe = Rol::where('slug', 'jefe')->first();
        if ($reportes && $jefe) {
            RolModulo::firstOrCreate(['rol_id' => $jefe->id, 'modulo_id' => $reportes->id], $soloVer);
        }
    }
}
