<?php

namespace Database\Seeders;

use App\Models\Rol;
use App\Services\ModulosOpcionales;
use Illuminate\Database\Seeder;

class RolSeeder extends Seeder
{
    public function run(): void
    {
        $roles = [
            ['administrador', 'Administrador', 'rol.administrador', 'Administra usuarios, configuración y seguridad', 'ShieldCheck', 1],
            ['jefe', 'Jefe', 'rol.jefe', 'Revisa entregables, califica y aprueba fases', 'ClipboardCheck', 2],
            ['consultor', 'Consultor', 'rol.consultor', 'Envía avances y atiende observaciones', 'Briefcase', 3],
            // Etapa 13: se enciende junto con el modulo opcional "contraparte".
            ['contraparte', 'Contraparte', 'rol.contraparte', 'Representa a la entidad: otorga u observa conformidades', 'Handshake', 4],
        ];

        foreach ($roles as [$slug, $nombre, $etiqueta, $descripcion, $icono, $orden]) {
            Rol::withTrashed()->firstOrCreate(['slug' => $slug], [
                'nombre' => $nombre,
                'etiqueta_clave' => $etiqueta,
                'descripcion' => $descripcion,
                'icono' => $icono,
                'es_sistema' => true,
                'visible_login' => true,
                'orden' => $orden,
                'activo' => $slug !== 'contraparte' || ModulosOpcionales::activo('contraparte'),
            ]);
        }
    }
}
