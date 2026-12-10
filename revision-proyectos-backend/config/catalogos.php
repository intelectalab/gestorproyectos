<?php

/*
| Donde se usa cada catalogo: codigo => [[tabla, columna], ...].
| Sirve para mostrar "En uso" y para impedir enviar a la Papelera un
| elemento que todavia tienen registros. Agregar aqui cada nuevo uso.
*/
return [
    'uso' => [
        'tipos_entidad' => [['entidades', 'tipo_entidad_id']],
        'sectores' => [['entidades', 'sector_id']],
        'areas' => [['perfiles_jefe', 'area_id'], ['perfiles_consultor', 'area_id'], ['proyectos', 'area_id']],
        'temas' => [['jefe_tema', 'tema_id']],
        'tipos_centro_estudios' => [['perfiles_consultor', 'tipo_centro_id']],
        'categorias_proyecto' => [['proyectos', 'categoria_id']],
        'tipos_documento' => [['proyecto_documentos', 'tipo_documento_id']],
        'tipos_entregable' => [['fase_entregables_base', 'tipo_entregable_id'], ['entregables', 'tipo_entregable_id']],
    ],
];
