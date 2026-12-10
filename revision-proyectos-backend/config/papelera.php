<?php

use App\Models\Acta;
use App\Models\Archivo;
use App\Models\CatalogoItem;
use App\Models\CronogramaActividad;
use App\Models\Entidad;
use App\Models\EntidadContacto;
use App\Models\Entregable;
use App\Models\Indicador;
use App\Models\IndicadorMedicion;
use App\Models\Proyecto;
use App\Models\ProyectoDocumento;
use App\Models\Resultado;
use App\Models\Rol;
use App\Models\Rubrica;
use App\Models\TipoProyecto;
use App\Models\User;

/*
| Modelos que aparecen en la Papelera. Cada nuevo modelo con SoftDeletes
| que se pueda eliminar desde la interfaz debe agregarse aqui.
| Si el modelo tiene validarRestauracion(): ?string, se consulta antes de restaurar.
*/
return [
    'tipos' => [
        'usuarios' => ['modelo' => User::class, 'etiqueta' => 'termino.usuario'],
        'roles' => ['modelo' => Rol::class, 'etiqueta' => 'termino.rol'],
        'entidades' => ['modelo' => Entidad::class, 'etiqueta' => 'termino.entidad'],
        'contactos' => ['modelo' => EntidadContacto::class, 'etiqueta' => 'termino.contacto'],
        'catalogo_items' => ['modelo' => CatalogoItem::class, 'etiqueta' => 'termino.elemento_catalogo'],
        'archivos' => ['modelo' => Archivo::class, 'etiqueta' => 'termino.archivo'],
        'proyectos' => ['modelo' => Proyecto::class, 'etiqueta' => 'termino.proyecto'],
        'documentos' => ['modelo' => ProyectoDocumento::class, 'etiqueta' => 'termino.documento'],
        'rubricas' => ['modelo' => Rubrica::class, 'etiqueta' => 'termino.rubrica'],
        'tipos_proyecto' => ['modelo' => TipoProyecto::class, 'etiqueta' => 'termino.tipo_proyecto'],
        'entregables' => ['modelo' => Entregable::class, 'etiqueta' => 'termino.entregable'],
        'actividades' => ['modelo' => CronogramaActividad::class, 'etiqueta' => 'termino.actividad'],
        'actas' => ['modelo' => Acta::class, 'etiqueta' => 'termino.acta'],
        'indicadores' => ['modelo' => Indicador::class, 'etiqueta' => 'termino.indicador'],
        'mediciones' => ['modelo' => IndicadorMedicion::class, 'etiqueta' => 'termino.medicion'],
        'resultados' => ['modelo' => Resultado::class, 'etiqueta' => 'termino.resultado'],
    ],
];
