<?php

/*
| Tipos de notificacion: clave => [nombre visible, grupo, correo por defecto, icono].
| Cada persona puede activar o desactivar el correo de cada tipo; dentro del
| sistema siempre se muestran. Agregar aqui cada tipo nuevo.
*/
return [
    'tipos' => [
        'proyecto_asignado' => ['Me asignan a un proyecto', 'Proyectos', true, 'FolderKanban'],
        'proyecto_estado' => ['Cambia el estado de un proyecto mío', 'Proyectos', false, 'ToggleLeft'],
        'conflicto_declarado' => ['Un :jefe declara conflicto de interés', 'Proyectos', true, 'ShieldAlert'],
        'conflicto_atendido' => ['Se atiende mi conflicto de interés', 'Proyectos', true, 'ShieldCheck'],
        'equipo_cambio_solicitado' => ['Piden un cambio de equipo en un proyecto', 'Proyectos', true, 'UserPlus'],
        'equipo_cambio_resuelto' => ['Responden mi pedido de cambio de equipo', 'Proyectos', true, 'UserCheck'],
        'entregable_asignado' => ['Me asignan un entregable', 'Entregables', true, 'ClipboardList'],
        'entregable_entregado' => ['Un :consultor entrega para revisión', 'Entregables', true, 'Send'],
        'entregable_observado' => ['Observan mi entregable', 'Entregables', true, 'MessageSquareWarning'],
        'entregable_completado' => ['Completan o califican mi entregable', 'Entregables', true, 'Award'],
        'entregable_reabierto' => ['Reabren un entregable', 'Entregables', false, 'RotateCcw'],
        'entregable_por_vencer' => ['Un entregable mío está por vencer', 'Entregables', true, 'Clock'],
        'entregable_vencido' => ['Un entregable venció sin completarse', 'Entregables', true, 'AlarmClock'],
        'mensaje_hilo' => ['Nuevo mensaje en un hilo', 'Entregables', false, 'MessageSquare'],
        'consulta_nueva' => ['Nueva consulta en mi proyecto', 'Entregables', false, 'MessageSquarePlus'],
        'fase_aprobada' => ['Se aprueba una fase', 'Fases', true, 'CheckCircle2'],
        'fase_reabierta' => ['Se reabre una fase', 'Fases', true, 'RotateCcw'],
        'hito_presentado' => ['Presentan el informe de hito de una fase', 'Fases', true, 'Send'],
        'hito_observado' => ['Observan el informe de hito', 'Fases', true, 'MessageSquareWarning'],
        'actividad_asignada' => ['Me asignan una actividad del cronograma', 'Cronograma', false, 'CalendarRange'],
        'reprogramacion_solicitada' => ['Piden reprogramar una actividad', 'Cronograma', true, 'CalendarClock'],
        'reprogramacion_resuelta' => ['Responden mi pedido de reprogramación', 'Cronograma', true, 'CalendarCheck'],
        'acta_registrada' => ['Se registra un acta donde participé', 'Actas', false, 'NotebookPen'],
        'conformidad_solicitada' => ['Piden la conformidad de la :contraparte', 'Conformidades', true, 'Handshake'],
        'conformidad_respondida' => ['La :contraparte responde una conformidad', 'Conformidades', true, 'BadgeCheck'],
        'cuenta_bloqueada' => ['Se bloquea una cuenta por intentos fallidos', 'Seguridad', true, 'Lock'],
        'ip_bloqueada' => ['Se bloquea una IP por intentos fallidos', 'Seguridad', true, 'Lock'],
        'sesion_soporte' => ['Un administrador ingresa a mi cuenta (soporte)', 'Seguridad', true, 'UserCog'],
        'seguridad_cuenta' => ['Cambios de seguridad en mi cuenta (contraseña, 2FA)', 'Seguridad', true, 'ShieldCheck'],
    ],
];
