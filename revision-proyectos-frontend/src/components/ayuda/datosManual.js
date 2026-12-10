/**
 * Manual de Uso y Autoayuda Granular por Módulo y Subárea
 * Basado en la documentación oficial docs/manual/MANUAL_DE_USO.md
 */

export const MAPA_AYUDA_CONTEXTUAL = {
  // CONFIGURACION Y MANTENIMIENTO
  'configuracion': {
    id: 'configuracion',
    titulo: 'Configuración del Sistema',
    ruta: '/configuracion',
    roles: ['Administrador'],
    icono: 'SlidersHorizontal',
    resumen: 'Institución y política de privacidad, portada, apariencia, proyectos, semáforo, constancias, portal, módulos y mantenimiento.',
    queEstoyHaciendo: 'Desde este módulo configuras los parámetros que rigen todo el sistema: la identidad de la institución, la pantalla de ingreso, los colores y la tipografía, las reglas de los proyectos, el semáforo, las constancias, el portal público y los módulos opcionales. Cada pestaña se guarda con "Guardar cambios" (Módulos y Respaldos tienen sus propios botones).',
    subareas: {
      'institucion': {
        id: 'institucion',
        titulo: 'Datos de la Institución, Logo y Política de Privacidad',
        icono: 'Building2',
        queEstoyHaciendo: 'Configuras el nombre del sistema, el nombre y la sigla de la institución, sus datos de contacto, el pie de página de los PDF, el logo y la política de privacidad (Ley N.° 29733) que todos aceptan al ingresar.',
        accionesClave: [
          {
            nombre: 'Subir logo',
            descripcion: 'PNG, JPG o WEBP de hasta 1 MB, mejor con fondo transparente. Se usa en la barra lateral, el inicio de sesión, el portal, los correos y los PDF. Sin logo se muestra la sigla. Al subirlo, el sistema propone colores tomados del logo.'
          },
          {
            nombre: 'Pie de página de los PDF',
            descripcion: 'Texto que se imprime al pie de las actas, constancias y reportes en PDF.'
          },
          {
            nombre: 'Política de privacidad',
            descripcion: 'Texto de la política y su versión. Todos deben aceptarla al ingresar; si la dejas vacía, no se pide. Al cambiar la versión, todos deben aceptarla de nuevo. El mismo texto se publica en el portal.'
          }
        ],
        pasos: [
          'Completa el nombre de la institución, la sigla y los datos de contacto.',
          'En "Logo", pulsa "Subir logo" (o "Cambiar logo") y elige la imagen. Si aparecen "Colores tomados del logo", decide si los usas.',
          'Escribe o revisa la política de privacidad y su versión.',
          'Pulsa "Guardar cambios".'
        ],
        faqs: [
          {
            p: '¿Qué pasa si cambio la versión de la política de privacidad?',
            r: 'En su siguiente ingreso, cada usuario verá otra vez la ventana de la política y deberá aceptarla para continuar.'
          }
        ]
      },
      'login': {
        id: 'login',
        titulo: 'Portada y Pantalla de Inicio de Sesión',
        icono: 'LayoutDashboard',
        queEstoyHaciendo: 'Personalizas la pantalla de ingreso que ven todos antes de entrar al sistema, con una vista previa en escritorio y móvil que se actualiza mientras escribes.',
        accionesClave: [
          {
            nombre: 'Textos y tarjetas',
            descripcion: 'Título, título resaltado (en color de acento), descripción y hasta 3 tarjetas informativas con ícono, título (40 caracteres) y texto (90 caracteres).'
          },
          {
            nombre: 'Fondo y disposición',
            descripcion: 'Fondo del panel de presentación (Cuadrícula, Puntos, Ondas, Liso o una imagen de hasta 2 MB) y posición del panel (izquierda o derecha). En el celular el panel no se muestra.'
          },
          {
            nombre: 'Mostrar la elección de perfil',
            descripcion: 'Si la desmarcas, cada persona ingresa con su primer perfil y luego puede cambiarlo desde la barra superior.'
          },
          {
            nombre: 'Aviso temporal',
            descripcion: 'Mensaje de hasta 300 caracteres (por ejemplo, un mantenimiento programado) que se muestra en el ingreso hasta la fecha y hora de Lima que indiques; luego desaparece solo.'
          },
          {
            nombre: 'Colores de la portada',
            descripcion: 'Color principal (panel de presentación y botón Ingresar) y color de acento (título resaltado e íconos). Son los mismos colores de la pestaña Apariencia.'
          }
        ],
        pasos: [
          'Modifica los textos, las tarjetas, el fondo o el aviso temporal.',
          'Revisa el resultado en la "Vista previa en tiempo real" (Escritorio o Móvil).',
          'Pulsa "Guardar cambios" para aplicarlo a todos. "Restablecer valores originales" solo rellena el formulario.'
        ],
        consejos: [
          'Mantén los textos de las tarjetas breves para que se lean bien en computadoras y teléfonos.',
          'Una imagen de fondo funciona mejor si es horizontal y sin textos: el sistema le pone encima el color principal para que el texto se lea.'
        ]
      },
      'apariencia': {
        id: 'apariencia',
        titulo: 'Apariencia: Colores, Tipografía y Logos',
        icono: 'Palette',
        queEstoyHaciendo: 'Defines el aspecto de todo el sistema: el color principal (botones, enlaces y menú activo), el color de acento, la tipografía, las esquinas, el logo para fondo oscuro y el ícono de la pestaña del navegador.',
        accionesClave: [
          {
            nombre: 'Tomar colores del logo',
            descripcion: 'Si hay un logo cargado, propone colores a partir de él en el recuadro "Colores tomados del logo". Pulsa "Usar estos colores" o "Mantener los actuales". Solo llena los campos: se aplican al guardar.'
          },
          {
            nombre: 'Contraste (accesibilidad AA)',
            descripcion: 'Indica si el texto se lee bien sobre los colores elegidos. Si no cumple, ofrece un botón "Usar #XXXXXX" con un tono corregido.'
          },
          {
            nombre: 'Tipografía y esquinas',
            descripcion: 'Tipografía: Inter, Source Sans 3, Nunito Sans o Fuente del sistema (vienen incluidas en el sistema). Esquinas: Cuadrado, Suave (el diseño de siempre) o Redondeado.'
          },
          {
            nombre: 'Logo para fondo oscuro e ícono de la pestaña',
            descripcion: 'El logo para fondo oscuro (hasta 1 MB) se usa en modo oscuro y sobre el panel de color del login. El ícono de la pestaña (favicon) es un PNG o ICO cuadrado de hasta 256 KB; si no subes uno, se usa el logo.'
          }
        ],
        pasos: [
          'Elige los colores (o pulsa "Tomar colores del logo"), la tipografía y las esquinas.',
          'Sube, si quieres, el logo para fondo oscuro y el ícono de la pestaña.',
          'Revisa la vista previa en modo claro y oscuro.',
          'Pulsa "Guardar cambios": se aplica a todos los usuarios. Los correos y los PDF usan el logo y el color principal de forma automática.'
        ]
      },
      'consultas': {
        id: 'consultas',
        titulo: 'Consultas Externas de RUC y DNI',
        icono: 'Search',
        queEstoyHaciendo: 'Configuras la consulta a un proveedor externo para completar datos con el RUC o el DNI. Viene desactivada.',
        accionesClave: [
          {
            nombre: 'Activar consulta de RUC / DNI',
            descripcion: 'Mientras estén desactivadas, los datos se llenan a mano en los formularios.'
          },
          {
            nombre: 'Proveedor y token',
            descripcion: 'Elige el proveedor e ingresa su token. El token se guarda cifrado y no se vuelve a mostrar; déjalo vacío para conservar el que ya está guardado.'
          }
        ],
        pasos: [
          'Marca "Activar consulta de RUC" (o de DNI).',
          'Elige el proveedor e ingresa el token entregado por él.',
          'Pulsa "Guardar cambios".'
        ]
      },
      'proyectos': {
        id: 'proyectos',
        titulo: 'Reglas de Proyectos, Documentos e Informe de Hito',
        icono: 'FolderKanban',
        queEstoyHaciendo: 'Defines el prefijo del código de proyecto y las reglas que condicionan cuándo un proyecto puede empezar y cuándo se puede aprobar una fase.',
        accionesClave: [
          {
            nombre: 'Prefijo del código',
            descripcion: 'Por defecto PIA (PIA-2026-0001). La numeración se reinicia cada año. Cambiarlo solo afecta a los proyectos nuevos.'
          },
          {
            nombre: 'Exigir documentos obligatorios para pasar a "En ejecución"',
            descripcion: 'Acuerdo de confidencialidad y acta de propiedad intelectual; también la constancia del comité de ética si el módulo de ética está activo y el proyecto involucra personas.'
          },
          {
            nombre: 'Exigir el informe de hito para aprobar una fase',
            descripcion: 'El equipo presenta el informe con el análisis y el cumplimiento de los indicadores de la fase; sin él, la fase no se aprueba.'
          },
          {
            nombre: 'Cumplimiento mínimo del informe (%)',
            descripcion: 'Por defecto 70. Por debajo de este porcentaje la fase no se puede aprobar. Solo cuenta si la fase tiene indicadores.'
          }
        ],
        pasos: [
          'Revisa el prefijo y marca o desmarca las exigencias.',
          'Ajusta el cumplimiento mínimo del informe de hito.',
          'Pulsa "Guardar cambios". Las reglas se aplican desde ese momento.'
        ]
      },
      'semaforo': {
        id: 'semaforo',
        titulo: 'Parámetros del Semáforo de Seguimiento',
        icono: 'Activity',
        queEstoyHaciendo: 'Configuras los umbrales del semáforo que evalúa el retraso de los proyectos en ejecución.',
        accionesClave: [
          {
            nombre: 'Rojo: puntos de retraso',
            descripcion: 'Si el avance real está más de estos puntos por debajo del planificado (por defecto 15), el proyecto se pinta de rojo. También es rojo si hay un entregable obligatorio vencido.'
          },
          {
            nombre: 'Ámbar: puntos de retraso',
            descripcion: 'Diferencia a partir de la cual el proyecto se pone en ámbar (por defecto 5). Debe ser menor que la del rojo.'
          },
          {
            nombre: 'Ámbar: días antes del vencimiento',
            descripcion: 'Si un entregable obligatorio sin entregar vence en estos días o menos (por defecto 5), el semáforo pasa a ámbar.'
          }
        ],
        pasos: [
          'Modifica los umbrales.',
          'Pulsa "Guardar cambios". El semáforo de todos los proyectos en ejecución se recalcula; además se recalcula con cada cambio y cada madrugada.'
        ]
      },
      'constancias': {
        id: 'constancias',
        titulo: 'Constancias y Documentos PDF',
        icono: 'Award',
        queEstoyHaciendo: 'Configuras el código, el título y el firmante de las constancias con código QR, la firma escaneada y el aspecto de los PDF.',
        accionesClave: [
          {
            nombre: 'Prefijo del código',
            descripcion: 'Por defecto CST. Las constancias se numeran CST-2026-0001 y la numeración se reinicia cada año.'
          },
          {
            nombre: 'Firmante, cargo y firma escaneada',
            descripcion: 'Nombre y cargo de quien firma. La firma escaneada (PNG con fondo transparente o JPG, hasta 512 KB) se imprime sobre la línea de firma; no es pública, solo aparece en el PDF.'
          },
          {
            nombre: 'Franjas con el color principal en los PDF',
            descripcion: 'Una franja arriba y otra abajo de cada página de las actas, constancias y reportes.'
          },
          {
            nombre: 'Vista previa en PDF',
            descripcion: 'Abre una constancia de ejemplo con los valores del formulario, sin guardarlos.'
          }
        ],
        pasos: [
          'Completa el prefijo, el título impreso, el firmante y su cargo; sube la firma si corresponde.',
          'Pulsa "Vista previa en PDF" para revisar el resultado.',
          'Pulsa "Guardar cambios". Se aplica a las constancias que se emitan desde ahora; las ya emitidas conservan lo que se imprimió.'
        ]
      },
      'portal': {
        id: 'portal',
        titulo: 'Portal Público de Proyectos',
        icono: 'Globe',
        queEstoyHaciendo: 'Administras el portal donde cualquier persona, sin usuario, consulta los proyectos publicados y verifica constancias.',
        accionesClave: [
          {
            nombre: 'Mostrar el portal público',
            descripcion: 'Si lo desactivas, el portal muestra un aviso, pero la verificación de constancias por código sigue funcionando.'
          },
          {
            nombre: 'Encabezado propio',
            descripcion: 'Barra con el color principal, el logo y su propio título y subtítulo. Si no lo usas, se muestran el logo y el nombre del sistema.'
          },
          {
            nombre: 'Enlaces del pie',
            descripcion: 'Sitio web de la institución, contacto (correo o dirección web; si queda vacío se usa el correo de la institución) y el enlace a la política de privacidad.'
          }
        ],
        pasos: [
          'Activa o desactiva el portal y redacta su título y texto de presentación.',
          'Configura el encabezado y los enlaces del pie.',
          'Pulsa "Guardar cambios". Cada proyecto decide qué publica desde su botón "Visibilidad".'
        ]
      },
      'modulos': {
        id: 'modulos',
        titulo: 'Módulos Opcionales',
        icono: 'LayoutGrid',
        queEstoyHaciendo: 'Enciendes o apagas los módulos opcionales: Contraparte, Ética, TRL, Visitas de campo y CTI Vitae y ORCID.',
        accionesClave: [
          {
            nombre: 'Contraparte',
            descripcion: 'Usuarios de la entidad que ven sus proyectos y dan conformidad a entregables, resultados y cierre. Agrega la pestaña Conformidades.'
          },
          {
            nombre: 'Ética y TRL',
            descripcion: 'Ética: proyectos que involucran personas, con entregables y documentos de ética obligatorios. TRL: nivel de madurez tecnológica (1 a 9) inicial, meta y actual.'
          },
          {
            nombre: 'Visitas de campo y CTI Vitae y ORCID',
            descripcion: 'Visitas: actas de visitas programadas o sin aviso, con fotos. CTI Vitae y ORCID: esos datos en el perfil de jefes y consultores.'
          },
          {
            nombre: 'Guardar módulos',
            descripcion: 'Los módulos se guardan aparte del resto de la configuración, con su propio botón.'
          }
        ],
        pasos: [
          'Marca o desmarca los módulos que usará la institución.',
          'Pulsa "Guardar módulos".'
        ],
        consejos: [
          'Al apagar un módulo se ocultan sus opciones y campos, pero no se borra ningún dato: al encenderlo de nuevo todo vuelve a aparecer.'
        ]
      },
      'mantenimiento': {
        id: 'mantenimiento',
        titulo: 'Respaldos y Mantenimiento',
        icono: 'Database',
        queEstoyHaciendo: 'Ves el estado de los respaldos de la base de datos (fecha y tamaño del último respaldo, tamaño de la base y número de tablas), limpias la caché del sistema y descargas exportaciones rápidas a Excel.',
        accionesClave: [
          {
            nombre: 'Limpiar caché',
            descripcion: 'Borra la memoria caché de configuración, rutas y vistas. Soluciona desfases temporales después de cambiar la configuración.'
          },
          {
            nombre: 'Exportar datos rápidos',
            descripcion: 'Descarga directa a Excel de Proyectos (reporte general), Entregables (vencidos), Calificaciones e Indicadores. El enlace "Módulo de reportes" lleva a todos los reportes.'
          }
        ],
        pasos: [
          'Revisa la fecha del último respaldo.',
          'Si cambiaste la configuración y no ves el efecto, pulsa "Limpiar caché".',
          'Para una descarga rápida, pulsa la tarjeta del reporte que necesitas.'
        ]
      }
    }
  },

  // PANEL, PERFIL Y ASISTENTE
  'panel': {
    id: 'panel',
    titulo: 'Panel, Mi Perfil y Asistente',
    ruta: '/panel',
    roles: ['Administrador', 'Jefe', 'Consultor', 'Contraparte'],
    icono: 'LayoutDashboard',
    resumen: 'Panel de cada perfil, notificaciones, Mi perfil (foto, datos, constancias) y el asistente que responde preguntas con los datos del sistema.',
    queEstoyHaciendo: 'Son las herramientas comunes a todos los perfiles: el panel con tus pendientes, las notificaciones, tu perfil y el asistente.',
    subareas: {
      'panel': {
        id: 'panel',
        titulo: 'Panel',
        icono: 'LayoutDashboard',
        queEstoyHaciendo: 'Ves un resumen de lo que te toca según tu perfil: proyectos, entregables por revisar o por entregar, vencidos, próximas actividades o conformidades pendientes.',
        accionesClave: [
          {
            nombre: 'El asistente encontró pendientes',
            descripcion: 'Aviso con actividades atrasadas, acuerdos de acta vencidos y, para el consultor, entregables por vencer. Cada línea abre el asistente con esa pregunta.'
          },
          {
            nombre: 'Tarjetas y listas',
            descripcion: 'Cada tarjeta o fila lleva a la pantalla correspondiente (proyecto, entregable, actividad).'
          }
        ],
        pasos: [
          'Revisa las tarjetas de arriba para ver cuánto tienes pendiente.',
          'Pulsa una fila para ir directamente a lo que debes atender.'
        ]
      },
      'asistente': {
        id: 'asistente',
        titulo: 'Asistente',
        icono: 'MessagesSquare',
        queEstoyHaciendo: 'El asistente responde preguntas escritas con tus palabras usando los datos del sistema y los permisos de tu perfil. Ábrelo con el botón redondo de abajo a la derecha o con Alt+K.',
        accionesClave: [
          {
            nombre: 'Preguntas de ejemplo',
            descripcion: 'Al abrirlo muestra preguntas según tu perfil, por ejemplo "¿Qué tengo pendiente?", "¿Qué vence esta semana?" o "¿Cómo van los proyectos?".'
          },
          {
            nombre: 'Qué puede responder',
            descripcion: 'Pendientes y vencimientos, entregas por revisar, resumen de proyectos, la ficha de un proyecto por su código, actividades atrasadas, acuerdos de actas, constancias, personas y entidades, guías "cómo..." y llevarte a una pantalla ("ir a reportes").'
          },
          {
            nombre: 'Preguntar al asistente (ficha del proyecto)',
            descripcion: 'Abre el asistente con el contexto del proyecto: mientras la franja "Preguntas sobre PIA-..." esté fijada, las preguntas sin código se refieren a ese proyecto.'
          }
        ],
        pasos: [
          'Pulsa el botón redondo o Alt+K.',
          'Escribe tu pregunta (hasta 300 caracteres) y pulsa Enter, o elige una pregunta de ejemplo.',
          'Usa los botones de la respuesta para abrir el proyecto, el entregable, el cronograma o el acta.'
        ],
        consejos: [
          'Entiende periodos como "hoy", "esta semana", "este mes" o "este año", y códigos con o sin guiones ("pia 2026 2").',
          'La conversación se guarda solo en tu navegador y se borra al cerrar sesión, al cambiar de perfil o con "Borrar la conversación".'
        ]
      },
      'perfil': {
        id: 'perfil',
        titulo: 'Mi Perfil',
        icono: 'UserCheck',
        queEstoyHaciendo: 'Revisas tus datos, actualizas tu contacto y tu foto, gestionas tu contraseña y la verificación en dos pasos, y descargas tus constancias.',
        accionesClave: [
          {
            nombre: 'Foto de perfil',
            descripcion: 'JPG, PNG o WEBP de hasta 1 MB. Se ve en la barra superior, en el equipo del proyecto y en los hilos; nunca en el portal público.'
          },
          {
            nombre: 'Correo, celular y teléfono',
            descripcion: 'Para cambiar el correo se pide tu contraseña actual y se avisa al correo anterior.'
          },
          {
            nombre: 'CTI Vitae y ORCID',
            descripcion: 'Con ese módulo encendido, jefes y consultores registran su enlace de CTI Vitae y su ORCID (formato 0000-0000-0000-000X; se comprueba el dígito de control).'
          },
          {
            nombre: 'Currículum y constancias',
            descripcion: 'Jefes y consultores suben su currículum (PDF o Word, hasta 5 MB). En "Mis constancias" se descargan las constancias emitidas a tu nombre.'
          }
        ],
        pasos: [
          'Abre el menú de tu nombre (arriba a la derecha) y elige "Mi perfil".',
          'Actualiza tus datos y pulsa "Guardar mis datos".',
          'Usa "Subir foto", "Cambiar contraseña" o "Activar verificación en dos pasos" según necesites.'
        ]
      },
      'notificaciones': {
        id: 'notificaciones',
        titulo: 'Notificaciones',
        icono: 'Inbox',
        queEstoyHaciendo: 'La campana muestra cuántos avisos tienes sin leer. La pantalla Notificaciones los lista todos y permite elegir cuáles te llegan también por correo.',
        accionesClave: [
          {
            nombre: 'Campana',
            descripcion: 'Muestra los últimos avisos; al pulsar uno vas a la pantalla correspondiente.'
          },
          {
            nombre: 'Preferencias de correo',
            descripcion: 'Elige qué avisos quieres recibir por correo y pulsa "Guardar preferencias". Dentro del sistema siempre verás todos.'
          }
        ],
        pasos: [
          'Pulsa la campana y luego "Ver todas y preferencias".',
          'Filtra por "Todas" o "Sin leer" y por tipo.'
        ]
      }
    }
  },

  // ENTIDADES
  'entidades': {
    id: 'entidades',
    titulo: 'Entidades y Contactos',
    ruta: '/entidades',
    roles: ['Administrador'],
    icono: 'Building2',
    resumen: 'Empresas e instituciones con sus contactos, y accesos de contraparte.',
    queEstoyHaciendo: 'Registras las entidades con las que se ejecutan los proyectos y sus personas de contacto, y das acceso al sistema a las contrapartes.',
    subareas: {
      'entidades': {
        id: 'entidades',
        titulo: 'Registro de Entidades',
        icono: 'Building2',
        queEstoyHaciendo: 'Creas y editas entidades con su RUC, razón social, tipo, sector, ubicación y contactos.',
        accionesClave: [
          {
            nombre: 'Nueva entidad',
            descripcion: 'El RUC debe tener 11 dígitos, empezar con 10, 15, 16, 17 o 20 y tener el dígito verificador correcto. No puede repetirse.'
          },
          {
            nombre: 'Contactos',
            descripcion: 'Hasta 20 por entidad; uno es el principal (si no marcas ninguno, lo será el primero).'
          }
        ],
        pasos: [
          'Pulsa "Nueva entidad" y completa los datos.',
          'Agrega los contactos y marca al principal.',
          'Pulsa "Guardar".'
        ]
      },
      'accesos': {
        id: 'accesos',
        titulo: 'Accesos de Contraparte',
        icono: 'UserCheck',
        queEstoyHaciendo: 'Con el módulo Contraparte encendido, das a un contacto de la entidad una cuenta con el perfil Contraparte: verá los proyectos en ejecución y culminados de su entidad y otorgará u observará conformidades.',
        accionesClave: [
          {
            nombre: 'Dar acceso',
            descripcion: 'Crea la cuenta con el documento, nombres, correo y usuario del contacto (necesita correo). La contraseña temporal se envía por correo si el correo de bienvenida está activo; si no, se muestra para entregarla personalmente.'
          },
          {
            nombre: 'Quitar acceso / Reactivar acceso',
            descripcion: 'Quitar desactiva la cuenta y cierra sus sesiones; su historial de conformidades se conserva.'
          }
        ],
        pasos: [
          'Pulsa el botón "Accesos de contraparte" (apretón de manos) de la entidad.',
          'Pulsa "Dar acceso" en el contacto, revisa los datos y pulsa "Crear acceso".'
        ]
      }
    }
  },

  // PROYECTOS Y FICHAS
  'proyectos': {
    id: 'proyectos',
    titulo: 'Proyectos de Investigación',
    ruta: '/proyectos',
    roles: ['Administrador', 'Jefe', 'Consultor', 'Contraparte'],
    icono: 'FolderKanban',
    resumen: 'Ficha del proyecto, equipo, documentos, cronograma, fases, informe de hito, entregables, resultados, conformidades y constancias.',
    queEstoyHaciendo: 'Gestionas los proyectos de investigación aplicada suscritos con entidades externas, controlas su avance, revisas el semáforo y monitoreas su ejecución.',
    subareas: {
      'lista': {
        id: 'lista',
        titulo: 'Lista y Creación de Proyectos',
        icono: 'Layers',
        queEstoyHaciendo: 'Ves los proyectos que te corresponden con filtros por estado, categoría, tipo, fase y jefe. El administrador crea proyectos nuevos.',
        accionesClave: [
          {
            nombre: 'Nuevo proyecto (Administrador)',
            descripcion: 'Formulario de cinco pasos: entidad y contacto, datos del proyecto, fechas de las fases, equipo y publicación. El código PIA-AAAA-0001 se asigna solo.'
          },
          {
            nombre: 'Guardar borrador / Crear como borrador',
            descripcion: 'Un borrador solo pide la entidad y el título. Si se exigen documentos obligatorios, el proyecto se crea en borrador hasta subirlos.'
          },
          {
            nombre: 'Semáforo',
            descripcion: 'Verde, ámbar o rojo según el avance real frente al planificado y los entregables obligatorios vencidos.'
          }
        ],
        pasos: [
          'Para buscar: escribe el código, el título o la entidad.',
          'Para ver el detalle: haz clic en el proyecto.',
          'Para crear (Administrador): pulsa "Nuevo proyecto", completa los cinco pasos y pulsa "Crear proyecto" o "Guardar borrador".'
        ]
      },
      'resumen': {
        id: 'resumen',
        titulo: 'Ficha del Proyecto (Resumen)',
        icono: 'FileText',
        queEstoyHaciendo: 'Consultas los datos generales del proyecto, su entidad, equipo, rúbrica y el cuadro de avance (real, planificado a hoy y semáforo).',
        accionesClave: [
          {
            nombre: 'Estado (Administrador)',
            descripcion: 'En ejecución y Suspendido se alternan; Borrador, Suspendido o Culminado pasan a Archivado. Siempre pide un motivo, que queda en el historial y se notifica al equipo.'
          },
          {
            nombre: 'Visibilidad (Administrador)',
            descripcion: 'Decide si el proyecto se publica en el portal y qué datos se muestran (código y título, resumen, categoría, fase y avance, fechas, entidad, equipo y resultados públicos).'
          },
          {
            nombre: 'Preguntar al asistente',
            descripcion: 'Abre el asistente con el contexto de este proyecto.'
          },
          {
            nombre: 'Eliminar (Administrador)',
            descripcion: 'Envía el proyecto a la Papelera; un administrador puede restaurarlo.'
          }
        ],
        pasos: [
          'Revisa los datos, el periodo y el avance.',
          'Para cambiar de estado, pulsa "Estado", elige el nuevo estado, escribe el motivo y confirma.'
        ]
      },
      'fases': {
        id: 'fases',
        titulo: 'Fases, Entregables e Informe de Hito',
        icono: 'GitFork',
        queEstoyHaciendo: 'Sigues el avance de las fases del proyecto, sus entregables y el informe de hito de la fase en curso.',
        accionesClave: [
          {
            nombre: 'Estados de fase',
            descripcion: 'No iniciada, En curso, En revisión (todos los obligatorios completados), Reabierta (nuevo ciclo) y Aprobada.'
          },
          {
            nombre: 'Informe de hito',
            descripcion: 'Lo redacta y presenta un consultor: análisis del avance y cumplimiento de los indicadores de la fase (un indicador sin medición cuenta 0 %). Si la exigencia está activa, debe estar presentado y alcanzar el umbral (por defecto 70 %) para aprobar la fase. El jefe principal puede observarlo.'
          },
          {
            nombre: 'Aprobar fase (Jefe principal)',
            descripcion: 'Califica la fase con la rúbrica del proyecto y pasa la siguiente a "En curso". Al aprobar la última, el proyecto culmina o, si la entidad tiene contraparte con acceso, se pide su conformidad de cierre.'
          },
          {
            nombre: 'Reabrir fase',
            descripcion: 'El jefe principal o el administrador reabren la última fase aprobada con un motivo: se abre un nuevo ciclo y lo anterior queda como historial.'
          }
        ],
        pasos: [
          'Revisa los entregables de cada fase y su estado.',
          'Consultor: abre el bloque "Informe de hito", escribe el análisis y pulsa "Presentar informe".',
          'Jefe principal: con los obligatorios completados y el informe presentado, pulsa "Aprobar fase".'
        ]
      },
      'cronograma': {
        id: 'cronograma',
        titulo: 'Cronograma, Calendario y Reprogramaciones',
        icono: 'Calendar',
        queEstoyHaciendo: 'Planificas las actividades e hitos de cada fase y comparas lo real con la línea base. Puedes verlo como tabla, diagrama de Gantt o calendario mensual.',
        accionesClave: [
          {
            nombre: 'Agregar actividad / Importar desde Excel',
            descripcion: 'El administrador y los jefes crean actividades (nombre, fase, responsable, fechas, avance, hito) o las importan con la plantilla de Excel.'
          },
          {
            nombre: 'Fijar línea base',
            descripcion: 'Guarda una copia de las fechas actuales para medir los retrasos. Cambiar las fechas después no modifica la línea base.'
          },
          {
            nombre: 'Cronograma adjunto',
            descripcion: 'Guarda el cronograma en su formato original (PDF, Excel o Project, hasta 25 MB); cada envío es una nueva versión.'
          },
          {
            nombre: 'Pedir reprogramación (Consultor responsable)',
            descripcion: 'En "Avance y reprogramación" se proponen nuevas fechas con un motivo. Un jefe o el administrador aprueba o rechaza; la línea base se conserva.'
          }
        ],
        pasos: [
          'Elige la vista: Tabla, Gantt o Calendario.',
          'Para actualizar tu avance, pulsa "Avance y reprogramación" en tu actividad, mueve la barra y pulsa "Guardar avance".',
          'Si no podrás cumplir las fechas, marca "Pedir reprogramación", indica las nuevas fechas y el motivo, y pulsa "Enviar solicitud".'
        ]
      },
      'calificaciones': {
        id: 'calificaciones',
        titulo: 'Calificaciones y Rúbricas',
        icono: 'Star',
        queEstoyHaciendo: 'Consultas la nota de cada fase y de cada entregable, y la nota final del proyecto (promedio ponderado por el peso de cada fase).',
        accionesClave: [
          {
            nombre: 'Ver criterios',
            descripcion: 'Despliega la nota por criterio de la rúbrica, quién calificó y cuándo.'
          }
        ],
        pasos: [
          'Revisa la nota de cada fase aprobada y la nota final (Parcial si faltan fases).'
        ]
      },
      'actas': {
        id: 'actas',
        titulo: 'Actas y Visitas de Campo del Proyecto',
        icono: 'FileText',
        queEstoyHaciendo: 'Ves las actas de reunión (ACT-001) y, con el módulo de visitas, las visitas de campo (VIS-001) de este proyecto.',
        accionesClave: [
          {
            nombre: 'Registrar acta / Registrar visita de campo',
            descripcion: 'El administrador y los jefes registran la reunión o visita con participantes, agenda, desarrollo y acuerdos. La fecha no puede ser futura.'
          },
          {
            nombre: 'Fotos de la visita',
            descripcion: 'Hasta 10 fotos JPG, PNG o WEBP de 5 MB cada una, que se agregan después de guardar la visita.'
          }
        ],
        pasos: [
          'Pulsa "Registrar acta" o "Registrar visita de campo" y completa el formulario.',
          'Asigna un responsable y una fecha a cada acuerdo; puedes crear la actividad en el cronograma.',
          'Pulsa el número del acta para ver su detalle, marcar lecturas o descargar el PDF.'
        ]
      },
      'indicadores': {
        id: 'indicadores',
        titulo: 'Indicadores y Mediciones',
        icono: 'TrendingUp',
        queEstoyHaciendo: 'Mides los resultados del proyecto frente a una meta. Los indicadores de una fase alimentan su informe de hito.',
        accionesClave: [
          {
            nombre: 'Agregar indicador',
            descripcion: 'Nombre, unidad, línea base, meta, fecha de la meta, medio de verificación y fase.'
          },
          {
            nombre: 'Registrar valor',
            descripcion: 'Fecha (no futura), valor medido, comentario y hasta 5 archivos de evidencia. El sistema calcula el cumplimiento.'
          }
        ],
        pasos: [
          'Pulsa "Registrar valor" en el indicador.',
          'Ingresa el valor y la evidencia y pulsa "Registrar".'
        ]
      },
      'resultados': {
        id: 'resultados',
        titulo: 'Resultados del Proyecto',
        icono: 'Award',
        queEstoyHaciendo: 'Registras los productos del proyecto (artículos, prototipos, software, capacitaciones, etc.) con sus evidencias.',
        accionesClave: [
          {
            nombre: 'Registrar resultado',
            descripcion: 'Tipo, fecha, título, descripción, enlace, fase (o el proyecto en general) y hasta 10 evidencias de 25 MB. Las evidencias nunca se publican.'
          },
          {
            nombre: 'Mostrar en el portal público',
            descripcion: 'Lo marca el jefe principal o el administrador. Se ve solo si el proyecto está publicado y tiene marcados los resultados públicos en su Visibilidad.'
          },
          {
            nombre: 'Requiere conformidad de la contraparte',
            descripcion: 'Con el módulo Contraparte, el resultado aparece en la pestaña Conformidades.'
          }
        ],
        pasos: [
          'Pulsa "Registrar resultado" y completa sus datos.',
          'Adjunta las evidencias y guarda.'
        ]
      },
      'equipo': {
        id: 'equipo',
        titulo: 'Equipo, Cambios de Equipo y Conflicto de Interés',
        icono: 'Users',
        queEstoyHaciendo: 'Ves a los integrantes del proyecto con su cargo y su declaración de conflicto de interés, los pedidos de cambio de equipo, el historial de participación y los contactos de la entidad.',
        accionesClave: [
          {
            nombre: 'Jefe principal y co-jefe',
            descripcion: 'El jefe principal aprueba las fases (solo hay uno). El co-jefe revisa, observa y califica, pero no aprueba fases.'
          },
          {
            nombre: 'Declaración de conflicto de interés',
            descripcion: 'Todo jefe debe declarar si tiene o no conflicto de interés (aviso "Declarar ahora" en la ficha del proyecto). Sin ella no puede observar, calificar ni aprobar. La declaración no se cambia después.'
          },
          {
            nombre: 'Solicitar cambio (Jefe principal)',
            descripcion: 'Pide una alta, baja, reemplazo o cambio de cargo con fecha efectiva y motivo. Un administrador lo aprueba o rechaza.'
          },
          {
            nombre: 'Editar equipo (Administrador)',
            descripcion: 'El administrador cambia el equipo directamente y resuelve los pedidos de cambio y los conflictos declarados ("Atender conflicto").'
          }
        ],
        pasos: [
          'Si eres jefe: pulsa "Declarar ahora", elige tu respuesta y pulsa "Enviar declaración".',
          'Si eres jefe principal y necesitas otra persona: pulsa "Solicitar cambio" en "Cambios de equipo".',
          'Si eres administrador: usa "Editar equipo" o "Aprobar" / "Rechazar" en los pedidos pendientes.'
        ]
      },
      'documentos': {
        id: 'documentos',
        titulo: 'Documentos del Proyecto',
        icono: 'Paperclip',
        queEstoyHaciendo: 'Guardas los documentos obligatorios (acuerdo de confidencialidad, acta de propiedad intelectual y, con ética, la constancia del comité de ética) y los generales (convenio, plan de trabajo, anexos), con nivel de acceso, versiones y registro de descargas.',
        accionesClave: [
          {
            nombre: 'Subir documento / Subir nueva versión',
            descripcion: 'PDF, Word, Excel, PowerPoint, ZIP o imagen, hasta 25 MB. Las versiones anteriores se conservan con su huella SHA-256.'
          },
          {
            nombre: 'Nivel de acceso',
            descripcion: 'Público: equipo, administradores y contraparte. Interno: equipo y administradores. Confidencial: administradores, jefe principal y contraparte.'
          },
          {
            nombre: 'Quién lo descargó (Administrador)',
            descripcion: 'Cada descarga queda registrada con usuario, versión, fecha e IP.'
          }
        ],
        pasos: [
          'Para un obligatorio, pulsa "Subir" en su fila; para otro documento, pulsa "Subir documento".',
          'Elige el nivel de acceso y el archivo y guarda.',
          'Para reemplazarlo sin perder el anterior, usa "Subir nueva versión".'
        ],
        consejos: [
          'Gestionan los documentos el administrador y los jefes del proyecto mientras no esté culminado ni archivado.'
        ]
      },
      'consultas': {
        id: 'consultas',
        titulo: 'Consultas del Equipo',
        icono: 'MessagesSquare',
        queEstoyHaciendo: 'Ves las consultas del proyecto: dudas y coordinación entre el equipo. No cuentan para el avance del proyecto.',
        accionesClave: [
          {
            nombre: 'Nueva consulta',
            descripcion: 'Abre un hilo con asunto y mensaje. Se notifica a todo el equipo.'
          },
          {
            nombre: 'Sin leer',
            descripcion: 'Cada consulta muestra cuántos mensajes tiene y cuántos están sin leer.'
          }
        ],
        pasos: [
          'Pulsa "Nueva consulta", escribe el asunto y el detalle y envíala.',
          'Haz clic en una consulta para continuar la conversación. Quien la abrió o un jefe la cierra con "Cerrar consulta".'
        ]
      },
      'conformidades': {
        id: 'conformidades',
        titulo: 'Conformidades y Cierre del Proyecto',
        icono: 'FileCheck',
        queEstoyHaciendo: 'Con el módulo Contraparte, ves los entregables y resultados que requieren la conformidad de la entidad y el cierre del proyecto.',
        accionesClave: [
          {
            nombre: 'Pedir conformidad (Administrador o Jefe)',
            descripcion: 'Envía el pedido a la contraparte con un mensaje opcional. Un entregable debe estar completado. La conformidad es informativa: no bloquea la aprobación de fases.'
          },
          {
            nombre: 'Otorgar u Observar (Contraparte)',
            descripcion: 'La contraparte da su conformidad o explica qué observa para que el equipo lo corrija.'
          },
          {
            nombre: 'Conformidad de cierre',
            descripcion: 'Si la entidad tiene contraparte con acceso, al aprobar la última fase se pide automáticamente; al otorgarla, el proyecto culmina. Sin contraparte, el proyecto culmina al aprobar la última fase.'
          }
        ],
        pasos: [
          'Pulsa "Pedir conformidad" en el entregable o resultado y confirma.',
          'Revisa el estado: pendiente, otorgada u observada, y su historial.'
        ]
      },
      'historial': {
        id: 'historial',
        titulo: 'Historial del Proyecto',
        icono: 'History',
        queEstoyHaciendo: 'Consultas los movimientos registrados del proyecto: quién hizo cada cambio y cuándo.',
        accionesClave: [
          {
            nombre: 'Lista de movimientos',
            descripcion: 'Cada fila muestra la fecha y hora, la persona y la descripción del cambio.'
          }
        ],
        pasos: [
          'Revisa los movimientos de arriba (más recientes) hacia abajo.'
        ]
      },
      'constancia': {
        id: 'constancia',
        titulo: 'Constancias del Proyecto y de los Integrantes',
        icono: 'Award',
        queEstoyHaciendo: 'En un proyecto culminado, el administrador emite la constancia del proyecto y las de cada integrante, con código CST y QR verificable en el portal público.',
        accionesClave: [
          {
            nombre: 'Emitir constancia (Administrador)',
            descripcion: 'Genera el código CST-AAAA-0001 con la nota final y deja fija la información impresa.'
          },
          {
            nombre: 'Emitir las pendientes (Administrador)',
            descripcion: 'Emite una constancia para cada integrante sin constancia vigente, con su cargo y su periodo de participación (incluye a quienes salieron). Cada persona la descarga desde Mi perfil.'
          },
          {
            nombre: 'PDF, Verificar y Anular',
            descripcion: 'Descarga el PDF, abre la verificación pública o anula una constancia emitida por error (con motivo). La anulada se muestra como anulada en el portal.'
          }
        ],
        pasos: [
          'Si el proyecto está "Culminado", pulsa "Emitir constancia".',
          'Pulsa "Emitir las pendientes" para las constancias de los integrantes.',
          'Descarga el PDF de cada una.'
        ]
      }
    }
  },

  // ENTREGABLES Y REVISIONES
  'entregables': {
    id: 'entregables',
    titulo: 'Entregables y Calificaciones',
    ruta: '/entregables',
    roles: ['Administrador', 'Jefe', 'Consultor'],
    icono: 'FileCheck',
    resumen: 'Entrega de trabajos, revisión en hilo, observaciones, calificación con rúbrica y versiones de archivos.',
    queEstoyHaciendo: 'Es el centro de revisión: los consultores entregan sus trabajos y los jefes los observan o los completan y califican con la rúbrica.',
    subareas: {
      'bandeja': {
        id: 'bandeja',
        titulo: 'Bandeja de Entregables',
        icono: 'Inbox',
        queEstoyHaciendo: 'Ves los entregables y consultas que te tocan: el jefe, lo que debe revisar ("Por revisar"); el consultor, lo que debe entregar o corregir ("Mis tareas"); el administrador, el seguimiento de todos los proyectos.',
        accionesClave: [
          {
            nombre: 'Por atender / Vencidos / Todos',
            descripcion: 'Pestañas para priorizar lo pendiente y lo vencido.'
          },
          {
            nombre: 'Actividad',
            descripcion: 'Cada fila muestra cuántos mensajes tiene el hilo y, en rojo, cuántos están sin leer.'
          },
          {
            nombre: 'Estados',
            descripcion: 'Pendiente (por entregar), En revisión (entregado), Observado (debe corregirse) y Completado.'
          }
        ],
        pasos: [
          'Filtra por texto, proyecto, tipo o estado.',
          'Haz clic en una fila para abrir su hilo de revisión.'
        ]
      },
      'detalle': {
        id: 'detalle',
        titulo: 'Hilo de Revisión, Rúbrica y Versiones',
        icono: 'FileCheck',
        queEstoyHaciendo: 'Estás en el hilo del entregable: instrucciones, mensajes con archivos, versiones, calificación y cambios de estado.',
        accionesClave: [
          {
            nombre: 'Entregar para revisión (Consultor)',
            descripcion: 'Escribe un mensaje, adjunta hasta 10 archivos de 25 MB y marca "Entregar para revisión". Un archivo con el mismo nombre que uno anterior queda como nueva versión.'
          },
          {
            nombre: 'Enviar como observación (Jefe)',
            descripcion: 'Devuelve el entregable al consultor como "Observado" con lo que debe corregir.'
          },
          {
            nombre: 'Completar y calificar (Jefe)',
            descripcion: 'Nota por criterio de la rúbrica; el sistema calcula la nota final ponderada y el nivel. Requiere haber declarado el conflicto de interés.'
          },
          {
            nombre: 'Nuevo, Leído por y Citar',
            descripcion: 'Los mensajes que no habías leído llevan la marca "Nuevo". Bajo tus mensajes ves quién los leyó. "Citar" copia un mensaje en tu cuadro de texto.'
          }
        ],
        pasos: [
          '**Para entregar**: escribe el mensaje, adjunta los archivos, verifica "Entregar para revisión" y pulsa "Entregar".',
          '**Para observar**: escribe la observación, marca "Enviar como observación" y pulsa "Enviar observación".',
          '**Para calificar**: pulsa "Completar y calificar", escribe la nota de cada criterio y confirma.'
        ],
        consejos: [
          'Se conservan todas las versiones de los archivos con fecha, hora y autor.',
          'El administrador consulta los hilos, pero solo el equipo del proyecto escribe en ellos.'
        ]
      }
    }
  },

  // ACTAS
  'actas': {
    id: 'actas',
    titulo: 'Actas de Reunión y Visitas de Campo',
    ruta: '/actas',
    roles: ['Administrador', 'Jefe', 'Consultor'],
    icono: 'FileText',
    resumen: 'Reuniones de monitoreo y visitas de campo con participantes, acuerdos, lecturas y fotos.',
    queEstoyHaciendo: 'Documentas las reuniones de monitoreo y las visitas de campo de tus proyectos, con sus participantes, acuerdos y responsables.',
    subareas: {
      'lista': {
        id: 'lista',
        titulo: 'Registro y Búsqueda de Actas',
        icono: 'ListFilter',
        queEstoyHaciendo: 'Ves las actas y visitas de todos tus proyectos, con filtros por tipo (reuniones o visitas), fechas y lecturas pendientes.',
        accionesClave: [
          {
            nombre: 'Registrar acta',
            descripcion: 'Elige el proyecto y registra fecha (no futura), horas, modalidad, lugar, participantes, agenda, desarrollo y acuerdos. Recibe un correlativo ACT-001.'
          },
          {
            nombre: 'Registrar visita de campo',
            descripcion: 'Con el módulo de visitas: tipo Programada o Sin aviso y lugar. Recibe un correlativo VIS-001 y admite hasta 10 fotos después de guardarla.'
          },
          {
            nombre: 'Lectura y acuerdos',
            descripcion: 'El jefe confirma la lectura de cada participante ("Marcar lectura de todos") y marca los acuerdos cumplidos.'
          }
        ],
        pasos: [
          'Pulsa "Registrar acta" o "Registrar visita de campo", elige el proyecto y pulsa "Continuar".',
          'Completa los datos, los participantes y los acuerdos y pulsa "Guardar acta".',
          'Abre el acta para marcar lecturas, agregar fotos (visitas) o descargar el PDF.'
        ]
      }
    }
  },

  // FASES Y RUBRICAS
  'fases': {
    id: 'fases',
    titulo: 'Fases y Rúbricas',
    ruta: '/fases-rubricas',
    roles: ['Administrador'],
    icono: 'Layers',
    resumen: 'Tipos de proyecto con su plantilla de fases y entregables, y rúbricas de calificación.',
    queEstoyHaciendo: 'Defines los tipos de proyecto con su plantilla de fases (que se copia al crear cada proyecto) y las rúbricas con que se califican entregables y fases.',
    subareas: {
      'plantilla': {
        id: 'plantilla',
        titulo: 'Plantilla de Fases',
        icono: 'Layers',
        queEstoyHaciendo: 'Editas las fases de un tipo de proyecto: nombre, peso y entregables de plantilla.',
        accionesClave: [
          {
            nombre: 'Nuevo tipo',
            descripcion: 'Copia las fases y entregables de otro tipo o empieza con fases en blanco (2 a 10).'
          },
          {
            nombre: 'Entregables de la plantilla',
            descripcion: 'Hasta 15 por fase, con las casillas Obligatorio, Requiere conformidad (módulo Contraparte) y Solo si ética (módulo Ética).'
          }
        ],
        pasos: [
          'Elige el tipo de proyecto.',
          'Ajusta las fases y sus entregables; el total de pesos debe ser 100 %.',
          'Pulsa "Guardar plantilla". Se aplica a los proyectos nuevos y a las fases que empiecen desde ahora.'
        ]
      },
      'rubricas': {
        id: 'rubricas',
        titulo: 'Rúbricas',
        icono: 'Star',
        queEstoyHaciendo: 'Defines los criterios con su peso, la escala (por defecto 0 a 20) y los niveles de logro. Una rúbrica es la predeterminada.',
        accionesClave: [
          {
            nombre: 'Nueva rúbrica / Editar',
            descripcion: 'Los cambios no modifican las calificaciones ya registradas.'
          }
        ],
        pasos: [
          'Pulsa "Nueva rúbrica" o edita una existente.',
          'Ajusta criterios, pesos, escala y niveles y guarda.'
        ]
      }
    }
  },

  // SEGURIDAD Y PAPELERA
  'seguridad': {
    id: 'seguridad',
    titulo: 'Seguridad, Historial y Papelera',
    ruta: '/seguridad',
    roles: ['Administrador'],
    icono: 'ShieldCheck',
    resumen: 'Política de acceso, verificación en dos pasos, sesiones, bloqueos de cuentas e IP, historial de actividad y papelera.',
    queEstoyHaciendo: 'Revisas los accesos y operaciones del sistema, proteges las cuentas con la política de seguridad y recuperas información enviada a la Papelera.',
    subareas: {
      'seguridad': {
        id: 'seguridad',
        titulo: 'Administrador de Seguridad',
        icono: 'Shield',
        queEstoyHaciendo: 'Configuras la política de contraseñas, bloqueos y sesiones, y revisas sesiones abiertas, cuentas bloqueadas, intentos de acceso e IP bloqueadas.',
        accionesClave: [
          {
            nombre: 'Política',
            descripcion: 'Longitud mínima (8 a 64), vigencia, contraseñas que no se repiten, caracteres exigidos, intentos antes de bloquear, minutos de bloqueo, inactividad y duración de la sesión.'
          },
          {
            nombre: 'Bloqueo automático de IP',
            descripcion: 'Por defecto, 20 intentos fallidos desde una IP en 15 minutos la bloquean 60 minutos y se avisa a los administradores. Con 0 intentos no se bloquea.'
          },
          {
            nombre: 'Verificación en dos pasos obligatoria',
            descripcion: 'Elige los perfiles que deben activarla en su próximo ingreso.'
          },
          {
            nombre: 'Desbloquear cuentas e IP',
            descripcion: 'En "Cuentas bloqueadas" e "IP bloqueadas". Los bloqueos automáticos llevan la insignia "Automático".'
          }
        ],
        pasos: [
          'Ajusta la política y pulsa "Guardar política".',
          'Revisa las cuentas o IP bloqueadas y desbloquea si corresponde.'
        ]
      },
      'papelera': {
        id: 'papelera',
        titulo: 'Papelera (Restauración)',
        icono: 'Trash2',
        queEstoyHaciendo: 'Aquí encuentras los registros enviados a la Papelera (proyectos, documentos, entregables, usuarios, resultados, etc.). Se pueden restaurar con los mismos datos.',
        accionesClave: [
          {
            nombre: 'Restaurar registro',
            descripcion: 'Devuelve el registro a su módulo con los mismos datos que tenía. Está en el menú de tres puntos de cada fila.'
          }
        ],
        pasos: [
          'Localiza el registro con el buscador o el filtro por tipo.',
          'Abre el menú de tres puntos de la fila, elige "Restaurar registro" y confirma.'
        ]
      },
      'actividad': {
        id: 'actividad',
        titulo: 'Historial de Actividad',
        icono: 'History',
        queEstoyHaciendo: 'Consultas quién creó, editó, envió a la Papelera o restauró información, y los ingresos al sistema, con fecha, IP y detalle del cambio.',
        accionesClave: [
          {
            nombre: 'Filtros',
            descripcion: 'Por texto de la descripción, usuario, módulo, acción y rango de fechas.'
          },
          {
            nombre: 'Ver detalle',
            descripcion: 'Muestra el navegador, la IP y los valores anteriores y nuevos de cada campo.'
          },
          {
            nombre: 'Exportar a Excel',
            descripcion: 'Descarga los registros con los filtros aplicados, hasta los 10 000 más recientes. La exportación también queda registrada.'
          }
        ],
        pasos: [
          'Aplica los filtros que necesites.',
          'Pulsa "Ver detalle" en un registro o "Exportar a Excel" para descargar la lista.'
        ]
      }
    }
  },

  // USUARIOS Y ROLES
  'usuarios': {
    id: 'usuarios',
    titulo: 'Usuarios y Permisos',
    ruta: '/usuarios',
    roles: ['Administrador'],
    icono: 'Users',
    resumen: 'Cuentas y perfiles, importación desde Excel, sesión de soporte ("Ingresar como") y permisos por rol.',
    queEstoyHaciendo: 'Administras las cuentas de acceso del personal, de los investigadores y de las contrapartes, y los permisos de cada perfil.',
    subareas: {
      'usuarios': {
        id: 'usuarios',
        titulo: 'Gestión de Cuentas de Usuario',
        icono: 'UserCheck',
        queEstoyHaciendo: 'Creas usuarios con uno o varios perfiles, restableces contraseñas y ayudas a quien tiene problemas para ingresar.',
        accionesClave: [
          {
            nombre: 'Nuevo usuario',
            descripcion: 'Documento, nombres, correo, usuario y perfiles. Si dejas vacía la contraseña inicial, el sistema genera una temporal que se cambia en el primer ingreso.'
          },
          {
            nombre: 'Acciones (tres puntos)',
            descripcion: 'Editar datos, Restablecer contraseña, Desbloquear cuenta, Restablecer 2FA, Ingresar como este usuario y Enviar a la Papelera.'
          },
          {
            nombre: 'Ingresar como (sesión de soporte)',
            descripcion: 'Ves el sistema como otra persona, con un motivo y un tiempo límite. La persona recibe una notificación y todo queda registrado.'
          }
        ],
        pasos: [
          'Pulsa "Nuevo usuario", completa los datos y asigna sus perfiles.',
          'Entrega la contraseña temporal que muestra el sistema.'
        ]
      },
      'importar': {
        id: 'importar',
        titulo: 'Importar Usuarios desde Excel',
        icono: 'FileSpreadsheet',
        queEstoyHaciendo: 'Creas muchas cuentas a la vez a partir de la plantilla de Excel (perfiles administrador, jefe y consultor).',
        accionesClave: [
          {
            nombre: 'Descargar plantilla',
            descripcion: 'Hoja "Usuarios" con una persona por fila y hoja "Listas" con los perfiles y áreas válidos.'
          },
          {
            nombre: 'Revisar archivo',
            descripcion: 'Muestra cada fila como "Lista" o con sus errores (datos repetidos, perfil inexistente, formatos). Hasta 500 filas y 5 MB.'
          },
          {
            nombre: 'Importar y credenciales',
            descripcion: 'Solo se crean las filas sin errores. Descarga la lista de credenciales (CSV): las contraseñas temporales no se vuelven a mostrar.'
          }
        ],
        pasos: [
          'Pulsa "Importar desde Excel" y descarga la plantilla.',
          'Llena la plantilla, súbela y pulsa "Revisar archivo".',
          'Pulsa "Importar" y descarga la lista de credenciales.'
        ]
      },
      'roles': {
        id: 'roles',
        titulo: 'Roles y Permisos',
        icono: 'ShieldCheck',
        queEstoyHaciendo: 'Decides qué módulos ve cada perfil y si puede ver, crear, editar o eliminar en cada uno.',
        accionesClave: [
          {
            nombre: 'Guardar permisos',
            descripcion: 'Los roles marcados "Sistema" no se eliminan; la Papelera y el Administrador de seguridad son solo del administrador.'
          }
        ],
        pasos: [
          'Elige el rol a la izquierda.',
          'Marca los permisos por módulo y pulsa "Guardar permisos".'
        ]
      }
    }
  },

  // REPORTES
  'reportes': {
    id: 'reportes',
    titulo: 'Reportes',
    ruta: '/reportes',
    roles: ['Administrador', 'Jefe'],
    icono: 'FileSpreadsheet',
    resumen: 'Diez reportes con filtros, elección de columnas y exportación a PDF y Excel.',
    queEstoyHaciendo: 'Generas reportes de seguimiento: el administrador con todos los proyectos y el jefe solo con los suyos.',
    subareas: {
      'reportes': {
        id: 'reportes',
        titulo: 'Generación de Reportes',
        icono: 'Download',
        queEstoyHaciendo: 'Eliges un reporte, aplicas filtros y lo exportas con las columnas que necesitas.',
        accionesClave: [
          {
            nombre: 'Reportes disponibles',
            descripcion: 'General de proyectos, Proyectos por jefe, Proyectos por consultor, Entregables vencidos, Calificaciones, Cumplimiento de cronograma, Indicadores, Resultados por proyecto, Cumplimiento de hitos y Conformidades pendientes.'
          },
          {
            nombre: 'Columnas',
            descripcion: 'Elige qué columnas ver y exportar.'
          },
          {
            nombre: 'Exportar Excel / Exportar PDF',
            descripcion: 'Descarga el reporte con las columnas elegidas; el PDF lleva el logo y los colores de la institución.'
          }
        ],
        pasos: [
          'Elige el reporte y los filtros (fechas, texto, estado, categoría, jefe, consultor).',
          'Pulsa "Generar".',
          'Pulsa "Exportar Excel" o "Exportar PDF".'
        ]
      }
    }
  }
}

/**
 * Array plano para navegación global del Centro de Autoayuda
 */
export const MODULOS_AYUDA = Object.values(MAPA_AYUDA_CONTEXTUAL)

export const PREGUNTAS_FRECUENTES = [
  {
    pregunta: '¿Por qué no puedo calificar u observar un entregable como Jefe?',
    respuesta: 'Antes de observar, calificar o aprobar en un proyecto, el Jefe debe declarar si tiene conflicto de interés con el aviso "Declarar ahora" de la ficha del proyecto. Si declaró que tiene conflicto, debe esperar la decisión del administrador.',
    modulo: 'entregables'
  },
  {
    pregunta: '¿Por qué el proyecto no pasa al estado "En ejecución"?',
    respuesta: 'Si la institución exige documentos obligatorios (Configuración > Proyectos), primero hay que subir en la pestaña Documentos el acuerdo de confidencialidad, el acta de propiedad intelectual y, si corresponde, la constancia del comité de ética.',
    modulo: 'proyectos'
  },
  {
    pregunta: '¿Por qué no puedo aprobar la fase si todos los entregables están completos?',
    respuesta: 'Si la exigencia del informe de hito está activa, el informe de la fase debe estar presentado (no observado) y alcanzar el cumplimiento mínimo (por defecto 70 %). Además, solo el jefe principal aprueba, en la fase actual y con el proyecto en ejecución.',
    modulo: 'proyectos'
  },
  {
    pregunta: 'Aprobé la última fase y el proyecto sigue en ejecución, ¿por qué?',
    respuesta: 'La entidad tiene una contraparte con acceso: el proyecto culmina cuando ella otorga la conformidad de cierre en la pestaña Conformidades.',
    modulo: 'proyectos'
  },
  {
    pregunta: '¿Qué significa cuando el semáforo del proyecto se pone en rojo?',
    respuesta: 'Que el avance real está más de 15 puntos (valor configurable) por debajo del avance planificado según las fechas de las fases, o que hay al menos un entregable obligatorio vencido sin completar.',
    modulo: 'proyectos'
  },
  {
    pregunta: '¿Quién ve un documento confidencial?',
    respuesta: 'Los administradores, el jefe principal y la contraparte. Los documentos internos los ven el equipo y los administradores; los públicos, el equipo, los administradores y la contraparte.',
    modulo: 'proyectos'
  },
  {
    pregunta: '¿Cómo restauro un registro o proyecto que fue enviado a la Papelera?',
    respuesta: 'Vaya al menú "Papelera" (solo administrador). Busque el registro, abra el menú de tres puntos de la fila y elija "Restaurar registro". Vuelve a su módulo con los mismos datos.',
    modulo: 'seguridad'
  },
  {
    pregunta: 'Desde mi conexión no se puede ingresar, ¿qué pasó?',
    respuesta: 'Si hay muchos intentos fallidos desde una misma IP, el sistema la bloquea por un tiempo (por defecto 60 minutos). Un administrador puede desbloquearla en Administrador de seguridad > IP bloqueadas.',
    modulo: 'seguridad'
  },
  {
    pregunta: '¿Cómo cambio los colores, la tipografía y la pantalla de inicio de sesión?',
    respuesta: 'En "Configuración": la pestaña "Apariencia" tiene los colores (también "Tomar colores del logo"), la tipografía, las esquinas y los logos; la pestaña "Portada y Login" tiene los textos, las tarjetas, el fondo, el aviso temporal y la vista previa en tiempo real.',
    modulo: 'configuracion'
  },
  {
    pregunta: '¿Cómo creo muchos usuarios a la vez?',
    respuesta: 'En "Usuarios", pulse "Importar desde Excel", descargue la plantilla, llénela, súbala, revise los errores y pulse "Importar". Descargue la lista de credenciales: las contraseñas temporales no se vuelven a mostrar.',
    modulo: 'usuarios'
  },
  {
    pregunta: '¿Cómo uso el asistente?',
    respuesta: 'Pulse el botón redondo de abajo a la derecha o use Alt+K. Escriba su pregunta con sus palabras (por ejemplo "¿Qué vence esta semana?" o "¿Cómo va PIA-2026-0002?") o elija una pregunta de ejemplo. Responde con los datos que su perfil puede ver.'
  },
  {
    pregunta: '¿Por qué me pide aceptar una política de privacidad al ingresar?',
    respuesta: 'La institución exige aceptar su política de tratamiento de datos personales (Ley N.° 29733). Se vuelve a pedir cuando publica una nueva versión. Si no la acepta, solo puede cerrar sesión.'
  },
  {
    pregunta: '¿Quién ve mi foto de perfil?',
    respuesta: 'Los usuarios del sistema la ven en la barra superior, en el equipo del proyecto y en los hilos de los entregables. Nunca se muestra en el portal público.'
  }
]
