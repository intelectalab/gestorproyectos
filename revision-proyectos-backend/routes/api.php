<?php

use App\Http\Controllers\API\ActaController;
use App\Http\Controllers\API\ActividadController;
use App\Http\Controllers\API\AsistenteController;
use App\Http\Controllers\API\AuthController;
use App\Http\Controllers\API\BackupController;
use App\Http\Controllers\API\CambioEquipoController;
use App\Http\Controllers\API\CatalogoController;
use App\Http\Controllers\API\ConfiguracionController;
use App\Http\Controllers\API\ConformidadController;
use App\Http\Controllers\API\ConstanciaController;
use App\Http\Controllers\API\CorreoController;
use App\Http\Controllers\API\CronogramaController;
use App\Http\Controllers\API\DosFactorController;
use App\Http\Controllers\API\EntidadController;
use App\Http\Controllers\API\EntregableController;
use App\Http\Controllers\API\EtiquetaController;
use App\Http\Controllers\API\FaseAprobacionController;
use App\Http\Controllers\API\FaseController;
use App\Http\Controllers\API\IndicadorController;
use App\Http\Controllers\API\InformeHitoController;
use App\Http\Controllers\API\NotificacionController;
use App\Http\Controllers\API\PanelController;
use App\Http\Controllers\API\PlantillaCorreoController;
use App\Http\Controllers\API\PortalController;
use App\Http\Controllers\API\ReporteController;
use App\Http\Controllers\API\ResultadoController;
use App\Http\Controllers\API\ProyectoController;
use App\Http\Controllers\API\ProyectoDocumentoController;
use App\Http\Controllers\API\ProyectoEquipoController;
use App\Http\Controllers\API\RubricaController;
use App\Http\Controllers\API\PapeleraController;
use App\Http\Controllers\API\PerfilController;
use App\Http\Controllers\API\PublicoController;
use App\Http\Controllers\API\RolController;
use App\Http\Controllers\API\SeguridadController;
use App\Http\Controllers\API\UbigeoController;
use App\Http\Controllers\API\UsuarioController;
use Illuminate\Support\Facades\Route;

/*
| Publico (sin iniciar sesion)
*/
Route::get('publico/arranque', [PublicoController::class, 'arranque']);
Route::get('publico/logo', [PublicoController::class, 'logo']);
Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:login')->name('login');
Route::post('auth/2fa', [AuthController::class, 'verificarDosFactor'])->middleware('throttle:login');
Route::post('auth/recuperar', [AuthController::class, 'recuperar'])->middleware('throttle:5,1');
Route::post('auth/restablecer', [AuthController::class, 'restablecer'])->middleware('throttle:10,1');

// Portal publico y verificacion de constancias (sin sesion, con limite por IP)
Route::middleware('throttle:60,1')->prefix('publico')->group(function () {
    Route::get('portal/opciones', [PortalController::class, 'opciones']);
    Route::get('portal/proyectos', [PortalController::class, 'proyectos']);
    Route::get('portal/proyectos/{codigo}', [PortalController::class, 'proyecto']);
    Route::get('constancias/{codigo}', [PortalController::class, 'constancia']);
});

// Manual de uso en PDF (no esta en git: ver deploy/GUIA_PRODUCCION.md)
Route::get('manual/descargar', [PublicoController::class, 'manual'])->middleware('throttle:20,1');

/*
| Con sesion. "sesion" valida cuenta activa, rol activo y cambio de contrasena obligatorio.
*/
Route::middleware(['auth:sanctum', 'sesion'])->group(function () {
    Route::prefix('auth')->name('auth.')->group(function () {
        Route::get('me', [AuthController::class, 'me'])->name('me');
        Route::post('logout', [AuthController::class, 'logout'])->name('logout');
        Route::post('cambiar-password', [AuthController::class, 'cambiarPassword'])->name('cambiar-password');
        Route::post('cambiar-rol', [AuthController::class, 'cambiarRol'])->name('cambiar-rol');
        Route::put('tema', [AuthController::class, 'tema'])->name('tema');
        Route::post('salir-soporte', [AuthController::class, 'salirSoporte'])->name('salir-soporte');
    });

    // Verificacion en dos pasos de la propia cuenta (no disponible en sesion de soporte)
    Route::prefix('perfil/2fa')->name('dosfactor.')->group(function () {
        Route::get('/', [DosFactorController::class, 'estado'])->name('estado');
        Route::post('iniciar', [DosFactorController::class, 'iniciar'])->name('iniciar')->middleware('throttle:10,1');
        Route::post('confirmar', [DosFactorController::class, 'confirmar'])->name('confirmar')->middleware('throttle:10,1');
        Route::post('desactivar', [DosFactorController::class, 'desactivar'])->name('desactivar')->middleware('throttle:10,1');
        Route::post('codigos', [DosFactorController::class, 'regenerarCodigos'])->name('codigos')->middleware('throttle:10,1');
    });

    // Panel de inicio segun el perfil activo
    Route::get('panel', [PanelController::class, 'show'])->middleware('permiso:panel,ver');

    // Asistente tipo chat (solo lectura, salvo la memoria del buscador). Cada consulta aplica
    // el alcance y los permisos por modulo de la API (App\Services\Asistente).
    Route::prefix('asistente')->group(function () {
        Route::get('resumen', [AsistenteController::class, 'resumen']);
        Route::get('indice', [AsistenteController::class, 'indice']);
        Route::get('listas/{tipo}', [AsistenteController::class, 'listado'])->whereAlpha('tipo');
        Route::get('proyectos/{proyecto}/contexto', [AsistenteController::class, 'contexto'])->middleware('permiso:proyectos,ver');
        Route::get('personas/usuario/{usuario}', [AsistenteController::class, 'usuario']);
        Route::get('personas/entidad/{entidad}', [AsistenteController::class, 'entidad']);
        Route::get('alias', [AsistenteController::class, 'alias']);
        Route::post('alias', [AsistenteController::class, 'aprender'])->middleware('throttle:30,1');
    });

    // Notificaciones propias (cada persona, sin permiso de modulo)
    Route::get('notificaciones', [NotificacionController::class, 'index']);
    Route::get('notificaciones/resumen', [NotificacionController::class, 'resumen']);
    Route::post('notificaciones/leer-todas', [NotificacionController::class, 'leerTodas']);
    Route::get('notificaciones/preferencias', [NotificacionController::class, 'preferencias']);
    Route::put('notificaciones/preferencias', [NotificacionController::class, 'guardarPreferencias']);
    Route::post('notificaciones/{notificacion}/leer', [NotificacionController::class, 'leer']);
    Route::delete('notificaciones/{notificacion}', [NotificacionController::class, 'destroy']);

    // Mi perfil (cada persona, sin permiso de modulo)
    Route::get('perfil', [PerfilController::class, 'show']);
    Route::get('perfil/opciones', [PerfilController::class, 'opciones']);
    Route::put('perfil', [PerfilController::class, 'update']);
    Route::post('perfil/cv', [PerfilController::class, 'subirCv'])->middleware('throttle:10,1');
    Route::get('perfil/cv', [PerfilController::class, 'descargarCv']);
    Route::delete('perfil/cv', [PerfilController::class, 'quitarCv']);
    Route::post('perfil/foto', [PerfilController::class, 'subirFoto'])->middleware('throttle:10,1');
    Route::delete('perfil/foto', [PerfilController::class, 'quitarFoto']);
    Route::get('usuarios/{usuario}/foto', [PerfilController::class, 'foto']);
    Route::get('perfil/politica', [PerfilController::class, 'politica']);
    Route::post('perfil/politica', [PerfilController::class, 'aceptarPolitica'])->middleware('throttle:10,1');
    Route::get('perfil/constancias', [ConstanciaController::class, 'mias']);

    // Usuarios
    Route::get('usuarios', [UsuarioController::class, 'index'])->middleware('permiso:usuarios,ver');
    Route::get('usuarios/opciones', [UsuarioController::class, 'opciones'])->middleware('permiso:usuarios,ver');
    Route::get('usuarios/consultar-dni', [UsuarioController::class, 'consultarDni'])->middleware(['permiso:usuarios,crear', 'throttle:20,1']);
    Route::post('usuarios/{usuario}/cv', [UsuarioController::class, 'subirCv'])->middleware(['permiso:usuarios,editar', 'throttle:20,1']);
    Route::get('usuarios/{usuario}/cv', [UsuarioController::class, 'descargarCv'])->middleware('permiso:usuarios,ver');
    Route::delete('usuarios/{usuario}/cv', [UsuarioController::class, 'quitarCv'])->middleware('permiso:usuarios,editar');
    Route::get('usuarios/importar/plantilla', [UsuarioController::class, 'plantillaImportacion'])->middleware('permiso:usuarios,crear');
    Route::post('usuarios/importar/revisar', [UsuarioController::class, 'revisarImportacion'])->middleware(['permiso:usuarios,crear', 'throttle:20,1']);
    Route::post('usuarios/importar', [UsuarioController::class, 'importar'])->middleware(['permiso:usuarios,crear', 'throttle:10,1']);
    Route::post('usuarios', [UsuarioController::class, 'store'])->middleware('permiso:usuarios,crear');
    Route::get('usuarios/{usuario}', [UsuarioController::class, 'show'])->middleware('permiso:usuarios,ver');
    Route::put('usuarios/{usuario}', [UsuarioController::class, 'update'])->middleware('permiso:usuarios,editar');
    Route::delete('usuarios/{usuario}', [UsuarioController::class, 'destroy'])->middleware('permiso:usuarios,eliminar');
    Route::post('usuarios/{usuario}/desbloquear', [UsuarioController::class, 'desbloquear'])->middleware('permiso:usuarios,editar');
    Route::post('usuarios/{usuario}/restablecer-password', [UsuarioController::class, 'restablecerPassword'])->middleware('permiso:usuarios,editar');
    Route::post('usuarios/{usuario}/2fa/restablecer', [UsuarioController::class, 'restablecerDosFactor'])->middleware('permiso:usuarios,editar');
    Route::post('entidad-contactos/{contacto}/acceso', [UsuarioController::class, 'darAccesoContraparte'])->middleware('permiso:usuarios,crear');
    Route::delete('entidad-contactos/{contacto}/acceso', [UsuarioController::class, 'quitarAccesoContraparte'])->middleware('permiso:usuarios,editar');
    Route::post('usuarios/{usuario}/ingresar-como', [UsuarioController::class, 'ingresarComo'])
        ->name('usuarios.ingresar-como')->middleware(['permiso:usuarios,editar', 'throttle:10,1']);

    // Administrador de seguridad
    Route::get('seguridad/politica', [SeguridadController::class, 'politica'])->middleware('permiso:seguridad,ver');
    Route::put('seguridad/politica', [SeguridadController::class, 'guardarPolitica'])->middleware('permiso:seguridad,editar');
    Route::get('seguridad/sesiones', [SeguridadController::class, 'sesiones'])->middleware('permiso:seguridad,ver');
    Route::delete('seguridad/sesiones/{id}', [SeguridadController::class, 'cerrarSesion'])->whereNumber('id')->middleware('permiso:seguridad,editar');
    Route::get('seguridad/bloqueos', [SeguridadController::class, 'bloqueos'])->middleware('permiso:seguridad,ver');
    Route::post('seguridad/bloqueos/{usuario}/desbloquear', [SeguridadController::class, 'desbloquearCuenta'])->middleware('permiso:seguridad,editar');
    Route::get('seguridad/intentos', [SeguridadController::class, 'intentos'])->middleware('permiso:seguridad,ver');
    Route::get('seguridad/ips', [SeguridadController::class, 'ips'])->middleware('permiso:seguridad,ver');
    Route::post('seguridad/ips', [SeguridadController::class, 'bloquearIp'])->middleware('permiso:seguridad,crear');
    Route::delete('seguridad/ips/{ip}', [SeguridadController::class, 'desbloquearIp'])->middleware('permiso:seguridad,eliminar');

    // Roles y permisos
    Route::get('roles', [RolController::class, 'index'])->middleware('permiso:roles,ver');
    Route::post('roles', [RolController::class, 'store'])->middleware('permiso:roles,crear');
    Route::put('roles/{rol}', [RolController::class, 'update'])->middleware('permiso:roles,editar');
    Route::delete('roles/{rol}', [RolController::class, 'destroy'])->middleware('permiso:roles,eliminar');
    Route::get('roles/{rol}/permisos', [RolController::class, 'permisos'])->middleware('permiso:roles,ver');
    Route::put('roles/{rol}/permisos', [RolController::class, 'guardarPermisos'])->middleware('permiso:roles,editar');

    // Etiquetas
    Route::get('etiquetas', [EtiquetaController::class, 'index'])->middleware('permiso:etiquetas,ver');
    Route::put('etiquetas/{etiqueta}', [EtiquetaController::class, 'update'])->middleware('permiso:etiquetas,editar');
    Route::post('etiquetas/{etiqueta}/restaurar', [EtiquetaController::class, 'restaurar'])->middleware('permiso:etiquetas,editar');

    // Historial de actividad
    Route::get('actividad', [ActividadController::class, 'index'])->middleware('permiso:actividad,ver');
    Route::get('actividad/filtros', [ActividadController::class, 'filtros'])->middleware('permiso:actividad,ver');
    Route::get('actividad/exportar', [ActividadController::class, 'exportar'])->middleware(['permiso:actividad,ver', 'throttle:10,1']);
    Route::get('actividad/{registro}', [ActividadController::class, 'show'])->middleware('permiso:actividad,ver');
    // Ocultar y volver a mostrar registros: solo superadministrador (lo valida el controlador).
    Route::post('actividad/ocultar', [ActividadController::class, 'ocultar'])->middleware('permiso:actividad,ver');
    Route::post('actividad/mostrar', [ActividadController::class, 'mostrar'])->middleware('permiso:actividad,ver');

    // Papelera
    Route::get('papelera', [PapeleraController::class, 'index'])->middleware('permiso:papelera,ver');
    Route::post('papelera/{tipo}/{id}/restaurar', [PapeleraController::class, 'restaurar'])
        ->whereNumber('id')->middleware('permiso:papelera,editar');
    Route::delete('papelera/vaciar', [PapeleraController::class, 'vaciar']);
    Route::delete('papelera/{tipo}/{id}', [PapeleraController::class, 'destruir'])
        ->whereNumber('id');

    // Listas para formularios (cualquier usuario con sesion)
    Route::get('catalogos/opciones', [CatalogoController::class, 'opciones']);
    Route::get('ubigeo/distritos', [UbigeoController::class, 'distritos']);
    Route::get('ubigeo/departamentos', [UbigeoController::class, 'departamentos']);

    // Catalogos
    Route::get('catalogos', [CatalogoController::class, 'index'])->middleware('permiso:catalogos,ver');
    Route::get('catalogos/{catalogo}/items', [CatalogoController::class, 'items'])->middleware('permiso:catalogos,ver');
    Route::post('catalogos/{catalogo}/items', [CatalogoController::class, 'store'])->middleware('permiso:catalogos,crear');
    Route::put('catalogo-items/{item}', [CatalogoController::class, 'update'])->middleware('permiso:catalogos,editar');
    Route::delete('catalogo-items/{item}', [CatalogoController::class, 'destroy'])->middleware('permiso:catalogos,eliminar');

    // Configuracion general
    Route::get('configuracion', [ConfiguracionController::class, 'show'])->middleware('permiso:configuracion,ver');
    Route::put('configuracion', [ConfiguracionController::class, 'update'])->middleware('permiso:configuracion,editar');
    Route::post('configuracion/logo', [ConfiguracionController::class, 'subirLogo'])->middleware('permiso:configuracion,editar');
    Route::delete('configuracion/logo', [ConfiguracionController::class, 'quitarLogo'])->middleware('permiso:configuracion,editar');
    Route::get('configuracion/modulos', [ConfiguracionController::class, 'modulos'])->middleware('permiso:configuracion,ver');
    Route::put('configuracion/modulos', [ConfiguracionController::class, 'guardarModulos'])->middleware('permiso:configuracion,editar');
    Route::get('configuracion/mantenimiento/estado', [BackupController::class, 'estado'])->middleware('permiso:configuracion,ver');
    Route::post('configuracion/mantenimiento/respaldo', [BackupController::class, 'respaldar'])->middleware('permiso:configuracion,editar');
    Route::get('configuracion/mantenimiento/copia-completa', [BackupController::class, 'copiaCompleta'])->middleware('permiso:configuracion,ver');
    Route::get('configuracion/mantenimiento/descargar/{archivo}', [BackupController::class, 'descargar'])->middleware('permiso:configuracion,ver');
    Route::post('configuracion/mantenimiento/restaurar', [BackupController::class, 'restaurar'])->middleware('permiso:configuracion,editar');
    Route::post('configuracion/mantenimiento/limpiar-cache', [BackupController::class, 'limpiarCache'])->middleware('permiso:configuracion,editar');

    // Correo de envio (modulo solo para superadministrador)
    Route::get('correo', [CorreoController::class, 'show'])->middleware('permiso:correo,ver');
    Route::put('correo', [CorreoController::class, 'update'])->middleware('permiso:correo,editar');
    Route::post('correo/prueba', [CorreoController::class, 'prueba'])->middleware(['permiso:correo,editar', 'throttle:5,1']);
    Route::get('correo/plantillas', [PlantillaCorreoController::class, 'index'])->middleware('permiso:correo,ver');
    Route::get('correo/plantillas/{codigo}', [PlantillaCorreoController::class, 'show'])->middleware('permiso:correo,ver');
    Route::put('correo/plantillas/{codigo}', [PlantillaCorreoController::class, 'update'])->middleware('permiso:correo,editar');
    Route::post('correo/plantillas/{codigo}/prueba', [PlantillaCorreoController::class, 'enviarPrueba'])->middleware(['permiso:correo,editar', 'throttle:10,1']);
    Route::post('correo/plantillas/{codigo}/restablecer', [PlantillaCorreoController::class, 'restablecer'])->middleware('permiso:correo,editar');
    Route::post('correo/plantillas-vista-previa', [PlantillaCorreoController::class, 'vistaPrevia'])->middleware('permiso:correo,ver');

    // Fases y rubricas
    Route::get('fases', [FaseController::class, 'index'])->middleware('permiso:fases,ver');
    Route::post('tipos-proyecto', [FaseController::class, 'storeTipo'])->middleware('permiso:fases,crear');
    Route::put('tipos-proyecto/{tipo}', [FaseController::class, 'updateTipo'])->middleware('permiso:fases,editar');
    Route::delete('tipos-proyecto/{tipo}', [FaseController::class, 'destroyTipo'])->middleware('permiso:fases,eliminar');
    Route::put('tipos-proyecto/{tipo}/fases', [FaseController::class, 'update'])->middleware('permiso:fases,editar');
    Route::get('rubricas', [RubricaController::class, 'index'])->middleware('permiso:fases,ver');
    Route::post('rubricas', [RubricaController::class, 'store'])->middleware('permiso:fases,crear');
    Route::put('rubricas/{rubrica}', [RubricaController::class, 'update'])->middleware('permiso:fases,editar');
    Route::delete('rubricas/{rubrica}', [RubricaController::class, 'destroy'])->middleware('permiso:fases,eliminar');

    // Proyectos (el alcance por persona lo aplica AccesoProyectos)
    Route::get('proyectos', [ProyectoController::class, 'index'])->middleware('permiso:proyectos,ver');
    Route::get('proyectos/opciones', [ProyectoController::class, 'opciones'])->middleware('permiso:proyectos,ver');
    Route::get('proyectos/mis-declaraciones', [ProyectoController::class, 'misDeclaraciones'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('proyectos', [ProyectoController::class, 'store'])->middleware('permiso:proyectos,crear');
    Route::get('proyectos/{proyecto}', [ProyectoController::class, 'show'])->middleware('permiso:proyectos,ver');
    Route::put('proyectos/{proyecto}', [ProyectoController::class, 'update'])->middleware('permiso:proyectos,editar');
    Route::delete('proyectos/{proyecto}', [ProyectoController::class, 'destroy'])->middleware('permiso:proyectos,eliminar');
    Route::put('proyectos/{proyecto}/estado', [ProyectoController::class, 'cambiarEstado'])->middleware('permiso:proyectos,editar');
    Route::put('proyectos/{proyecto}/publicacion', [ProyectoController::class, 'updatePublicacion'])->middleware('permiso:proyectos,editar');
    Route::get('proyectos/{proyecto}/historial', [ProyectoController::class, 'historial'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::put('proyectos/{proyecto}/equipo', [ProyectoEquipoController::class, 'actualizar'])->middleware('permiso:proyectos,editar');
    Route::post('proyectos/{proyecto}/conflicto', [ProyectoEquipoController::class, 'declarar'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    // Cambios de equipo con solicitud y aprobacion
    Route::get('proyectos/{proyecto}/cambios-equipo', [CambioEquipoController::class, 'index'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('proyectos/{proyecto}/cambios-equipo', [CambioEquipoController::class, 'store'])->middleware(['permiso:proyectos,ver', 'throttle:20,1', 'no_contraparte']);
    Route::post('cambios-equipo/{cambio}/resolver', [CambioEquipoController::class, 'resolver'])->middleware('permiso:proyectos,editar');
    Route::post('cambios-equipo/{cambio}/anular', [CambioEquipoController::class, 'anular'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('proyectos/{proyecto}/conflictos/{declaracion}/atender', [ProyectoEquipoController::class, 'atender'])->middleware('permiso:proyectos,editar');
    Route::get('proyectos/{proyecto}/documentos', [ProyectoDocumentoController::class, 'index'])->middleware('permiso:proyectos,ver');
    Route::post('proyectos/{proyecto}/documentos', [ProyectoDocumentoController::class, 'store'])->middleware(['permiso:proyectos,ver', 'throttle:30,1', 'no_contraparte']);
    Route::post('proyectos/{proyecto}/documentos/{documento}/version', [ProyectoDocumentoController::class, 'nuevaVersion'])->middleware(['permiso:proyectos,ver', 'throttle:30,1', 'no_contraparte']);
    Route::get('proyectos/{proyecto}/documentos/{documento}/versiones', [ProyectoDocumentoController::class, 'versiones'])->middleware('permiso:proyectos,ver');
    Route::get('proyectos/{proyecto}/documentos/{documento}/descargar', [ProyectoDocumentoController::class, 'descargar'])->middleware('permiso:proyectos,ver');
    Route::put('proyectos/{proyecto}/documentos/{documento}', [ProyectoDocumentoController::class, 'update'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::get('proyectos/{proyecto}/documentos/{documento}/descargas', [ProyectoDocumentoController::class, 'descargas'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::delete('proyectos/{proyecto}/documentos/{documento}', [ProyectoDocumentoController::class, 'destroy'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);

    // Entregables, hilos y calificaciones (el rol dentro del proyecto lo revisa el controlador)
    Route::get('entregables', [EntregableController::class, 'index'])->middleware('permiso:entregables,ver');
    Route::get('entregables/{entregable}', [EntregableController::class, 'show'])->middleware('permiso:entregables,ver');
    Route::put('entregables/{entregable}', [EntregableController::class, 'update'])->middleware('permiso:entregables,ver');
    Route::delete('entregables/{entregable}', [EntregableController::class, 'destroy'])->middleware('permiso:entregables,ver');
    Route::post('entregables/{entregable}/mensajes', [EntregableController::class, 'mensaje'])->middleware(['permiso:entregables,ver', 'throttle:30,1']);
    Route::post('entregables/{entregable}/completar', [EntregableController::class, 'completar'])->middleware('permiso:entregables,ver');
    Route::post('entregables/{entregable}/reabrir', [EntregableController::class, 'reabrir'])->middleware('permiso:entregables,ver');
    Route::get('entregables/{entregable}/adjuntos/{archivo}', [EntregableController::class, 'descargarAdjunto'])->middleware('permiso:entregables,ver');
    Route::get('proyectos/{proyecto}/entregables', [EntregableController::class, 'porProyecto'])->middleware('permiso:entregables,ver');
    Route::post('proyectos/{proyecto}/entregables', [EntregableController::class, 'store'])->middleware('permiso:entregables,ver');
    Route::post('proyectos/{proyecto}/consultas', [EntregableController::class, 'storeConsulta'])->middleware(['permiso:entregables,ver', 'throttle:30,1']);
    Route::get('proyectos/{proyecto}/calificaciones', [FaseAprobacionController::class, 'calificaciones'])->middleware('permiso:entregables,ver');
    Route::post('proyecto-fases/{fase}/aprobar', [FaseAprobacionController::class, 'aprobar'])->middleware('permiso:entregables,ver');
    Route::post('proyecto-fases/{fase}/reabrir', [FaseAprobacionController::class, 'reabrir'])->middleware('permiso:entregables,ver');
    // Informe de hito de la fase (compuerta de aprobacion)
    Route::get('proyecto-fases/{fase}/informe', [InformeHitoController::class, 'show'])->middleware('permiso:entregables,ver');
    Route::put('proyecto-fases/{fase}/informe', [InformeHitoController::class, 'update'])->middleware('permiso:entregables,ver');
    Route::post('proyecto-fases/{fase}/informe/presentar', [InformeHitoController::class, 'presentar'])->middleware(['permiso:entregables,ver', 'throttle:20,1']);
    Route::post('proyecto-fases/{fase}/informe/observar', [InformeHitoController::class, 'observar'])->middleware('permiso:entregables,ver');

    // Cronograma (actividades, linea base y reprogramaciones)
    Route::get('proyectos/{proyecto}/cronograma', [CronogramaController::class, 'show'])->middleware('permiso:proyectos,ver');
    Route::post('proyectos/{proyecto}/actividades', [CronogramaController::class, 'store'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('proyectos/{proyecto}/linea-base', [CronogramaController::class, 'fijarLineaBase'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::put('actividades/{actividad}', [CronogramaController::class, 'update'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::delete('actividades/{actividad}', [CronogramaController::class, 'destroy'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::put('actividades/{actividad}/avance', [CronogramaController::class, 'avance'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('actividades/{actividad}/reprogramaciones', [CronogramaController::class, 'solicitarReprogramacion'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('reprogramaciones/{reprogramacion}/resolver', [CronogramaController::class, 'resolverReprogramacion'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);

    Route::get('proyectos/{proyecto}/cronograma/plantilla', [CronogramaController::class, 'plantilla'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('proyectos/{proyecto}/cronograma/importar', [CronogramaController::class, 'importar'])->middleware(['permiso:proyectos,ver', 'throttle:10,1', 'no_contraparte']);
    Route::post('proyectos/{proyecto}/cronograma/adjunto', [CronogramaController::class, 'subirAdjunto'])->middleware(['permiso:proyectos,ver', 'throttle:20,1', 'no_contraparte']);
    Route::get('proyectos/{proyecto}/cronograma/adjunto', [CronogramaController::class, 'descargarAdjunto'])->middleware('permiso:proyectos,ver');

    // Constancias de culminacion
    Route::get('proyectos/{proyecto}/constancias', [ConstanciaController::class, 'porProyecto'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('proyectos/{proyecto}/constancias', [ConstanciaController::class, 'emitir'])->middleware('permiso:proyectos,editar');
    Route::post('proyectos/{proyecto}/constancias/integrantes', [ConstanciaController::class, 'emitirIntegrantes'])->middleware('permiso:proyectos,editar');
    Route::post('constancias/{constancia}/anular', [ConstanciaController::class, 'anular'])->middleware('permiso:proyectos,editar');
    Route::get('constancias/{constancia}/pdf', [ConstanciaController::class, 'pdf'])->middleware(['permiso:proyectos,ver', 'throttle:30,1', 'no_contraparte']);

    // Reportes
    Route::get('reportes/opciones', [ReporteController::class, 'opciones'])->middleware('permiso:reportes,ver');
    Route::get('reportes/{tipo}', [ReporteController::class, 'ver'])->middleware('permiso:reportes,ver');
    Route::get('reportes/{tipo}/excel', [ReporteController::class, 'excel'])->middleware(['permiso:reportes,ver', 'throttle:20,1']);
    Route::get('reportes/{tipo}/pdf', [ReporteController::class, 'pdf'])->middleware(['permiso:reportes,ver', 'throttle:20,1']);

    // Actas de reunion
    Route::get('actas', [ActaController::class, 'index'])->middleware('permiso:actas,ver');
    Route::get('proyectos/{proyecto}/actas', [ActaController::class, 'porProyecto'])->middleware('permiso:actas,ver');
    Route::post('proyectos/{proyecto}/actas', [ActaController::class, 'store'])->middleware('permiso:actas,ver');
    Route::get('actas/{acta}', [ActaController::class, 'show'])->middleware('permiso:actas,ver');
    Route::put('actas/{acta}', [ActaController::class, 'update'])->middleware('permiso:actas,ver');
    Route::delete('actas/{acta}', [ActaController::class, 'destroy'])->middleware('permiso:actas,ver');
    Route::post('actas/{acta}/lectura', [ActaController::class, 'lectura'])->middleware('permiso:actas,ver');
    Route::get('actas/{acta}/pdf', [ActaController::class, 'pdf'])->middleware(['permiso:actas,ver', 'throttle:30,1']);
    Route::post('actas/{acta}/fotos', [ActaController::class, 'subirFotos'])->middleware(['permiso:actas,ver', 'throttle:20,1']);
    Route::get('actas/{acta}/fotos/{archivo}', [ActaController::class, 'verFoto'])->middleware('permiso:actas,ver');
    Route::delete('actas/{acta}/fotos/{archivo}', [ActaController::class, 'quitarFoto'])->middleware('permiso:actas,ver');
    Route::put('acta-acuerdos/{acuerdo}', [ActaController::class, 'cumplimiento'])->middleware('permiso:actas,ver');

    // Indicadores
    // Resultados del proyecto (productos) con evidencias
    Route::get('proyectos/{proyecto}/resultados', [ResultadoController::class, 'index'])->middleware('permiso:proyectos,ver');
    Route::post('proyectos/{proyecto}/resultados', [ResultadoController::class, 'store'])->middleware(['permiso:proyectos,ver', 'throttle:30,1', 'no_contraparte']);
    Route::put('resultados/{resultado}', [ResultadoController::class, 'update'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::delete('resultados/{resultado}', [ResultadoController::class, 'destroy'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('resultados/{resultado}/evidencias', [ResultadoController::class, 'subirEvidencia'])->middleware(['permiso:proyectos,ver', 'throttle:30,1', 'no_contraparte']);
    Route::get('resultados/{resultado}/evidencias/{archivo}', [ResultadoController::class, 'descargarEvidencia'])->middleware('permiso:proyectos,ver');
    Route::delete('resultados/{resultado}/evidencias/{archivo}', [ResultadoController::class, 'eliminarEvidencia'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);

    // Conformidades de la contraparte (modulo opcional, Etapa 13)
    Route::get('proyectos/{proyecto}/conformidades', [ConformidadController::class, 'index'])->middleware('permiso:proyectos,ver');
    Route::post('proyectos/{proyecto}/conformidades', [ConformidadController::class, 'solicitar'])->middleware(['permiso:proyectos,ver', 'throttle:30,1']);
    Route::post('conformidades/{conformidad}/responder', [ConformidadController::class, 'responder'])->middleware(['permiso:proyectos,ver', 'throttle:30,1']);
    Route::post('proyectos/{proyecto}/culminar', [ConformidadController::class, 'culminar'])->middleware('permiso:proyectos,editar');
    Route::get('entregables/{entregable}/conformidad/archivos/{archivo}', [ConformidadController::class, 'descargarArchivo'])->middleware('permiso:proyectos,ver');

    Route::get('proyectos/{proyecto}/indicadores', [IndicadorController::class, 'index'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('proyectos/{proyecto}/indicadores', [IndicadorController::class, 'store'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::put('indicadores/{indicador}', [IndicadorController::class, 'update'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::delete('indicadores/{indicador}', [IndicadorController::class, 'destroy'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::post('indicadores/{indicador}/mediciones', [IndicadorController::class, 'medir'])->middleware(['permiso:proyectos,ver', 'throttle:30,1', 'no_contraparte']);
    Route::delete('mediciones/{medicion}', [IndicadorController::class, 'eliminarMedicion'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);
    Route::get('mediciones/{medicion}/evidencias/{archivo}', [IndicadorController::class, 'descargarEvidencia'])->middleware(['permiso:proyectos,ver', 'no_contraparte']);

    // Entidades y contactos
    Route::get('entidades', [EntidadController::class, 'index'])->middleware('permiso:entidades,ver');
    Route::get('entidades/consultar-ruc', [EntidadController::class, 'consultarRuc'])->middleware(['permiso:entidades,crear', 'throttle:20,1']);
    Route::post('entidades', [EntidadController::class, 'store'])->middleware('permiso:entidades,crear');
    Route::get('entidades/{entidad}', [EntidadController::class, 'show'])->middleware('permiso:entidades,ver');
    Route::put('entidades/{entidad}', [EntidadController::class, 'update'])->middleware('permiso:entidades,editar');
    Route::delete('entidades/{entidad}', [EntidadController::class, 'destroy'])->middleware('permiso:entidades,eliminar');
});

/*
| Personalizacion visual (CAMBIO 020): archivos de la identidad, politica en el portal,
| subida de archivos y vista previa en PDF de la constancia.
*/
Route::get('publico/archivo/{tipo}', [PublicoController::class, 'archivo'])->middleware('throttle:120,1');
Route::get('publico/portal/privacidad', [PublicoController::class, 'privacidad'])->middleware('throttle:60,1');
Route::middleware(['auth:sanctum', 'sesion'])->group(function () {
    Route::post('configuracion/archivo/{tipo}', [ConfiguracionController::class, 'subirArchivo'])->middleware(['permiso:configuracion,editar', 'throttle:30,1']);
    Route::get('configuracion/archivo/{tipo}', [ConfiguracionController::class, 'verArchivo'])->middleware('permiso:configuracion,ver');
    Route::post('configuracion/vista-previa-constancia', [ConfiguracionController::class, 'vistaPreviaConstancia'])->middleware(['permiso:configuracion,ver', 'throttle:20,1']);
});
