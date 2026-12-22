# Contrato PWA de MasterExpress Control

La primera entrega cubre instalación y trabajo desconectado acotado del rol Vendedor. La matriz de permisos y el vínculo comercial en servidor siguen sujetos al [alcance V1](ME-SCOPE-V1.md). Este contrato define requisitos de aceptación. Su publicación no habilita roles, operaciones ni almacenamiento local.

## Consulta y recuperación comercial en ME-VEN-05

El Vendedor prepara una copia privada desde Conectividad con una sesión en línea y acceso a Comercial y Catálogo. La descarga incluye la programación activa asignada desde el día operativo de Bogotá, sus inscripciones y los paquetes activos. Excluye programación histórica y cancelada, documentos, correos, teléfonos, perfiles, galerías y ventas históricas. Los paquetes guardan referencia, nombre, componentes, precio COP y revisión. Los listados consultan la copia y paginan de 25 en 25.

Laravel entrega el conjunto en una sola transacción de lectura con límites de 100 ceremonias, 1.000 inscripciones y 250 paquetes. Si se supera alguno, la actualización falla explícitamente y la copia se retira de la consulta. Una descarga interrumpida conserva la última copia completa que siga autorizada y vigente. El guardado reemplaza el conjunto en una transacción de IndexedDB. La clave de estructura v1 reutiliza el almacén de consultas y conserva los borradores existentes.

La retención máxima provisional es de 24 horas, con preparación automática, renovación a las seis horas y revalidación al recuperar el servicio. También se puede actualizar manualmente. Conectividad informa el momento de actualización, el vencimiento y el tamaño del ámbito. La cantidad de datos y la retención definitiva siguen pendientes de Ernesto.

La copia puede incluir una ceremonia autorizada con cero inscripciones. La búsqueda por documento requiere conexión. Una venta local guarda varias líneas o el paquete único del formato anterior. Su envío requiere confirmación explícita, autorización y revisión de los precios en Laravel.

### Preparación de registros de graduandos en ME-VEN-08D

Una copia vigente y autorizada por ceremonia permite preparar el registro en ese contexto. IndexedDB guarda el UUID, la ceremonia, los identificadores de los paquetes seleccionados y el vencimiento de la copia. La identificación, los nombres completos, los correos y los teléfonos se diligencian en línea. La preparación puede recuperarse tras reiniciar, y la vigencia vencida exige volver a comprobar el acceso en el servidor.

Laravel comprueba la cuenta, la autorización de ceremonia, la vigencia del evento y los duplicados antes de registrar. La consulta de recuperación se limita al actor y a la ceremonia autorizada vinculada al UUID. El dispositivo conserva una respuesta incierta y permite recuperar el resultado antes de repetir la solicitud. La preparación espera confirmación explícita. Solo una inscripción comercializable recuperada en el servidor permite continuar el carrito.

Una sesión abierta puede consultar la copia al perder la red o el servicio. La apertura en frío sin red muestra la pantalla pública, incluso si la URL lleva parámetros. Una revocación remota solo puede conocerse al recuperar conectividad. En línea, Laravel vuelve a autorizar las consultas, la descarga y cada envío. Un rechazo de sesión, de ámbito o de habilitación impide usar la copia como respuesta a ese rechazo.

El cierre de sesión limpia las copias, cancela consultas y retira la interfaz privada en las pestañas del mismo origen. Si ocurre sin conexión, queda una marca local sin datos de cuenta para completar el cierre en el servidor al reconectar. Los borradores y resultados permanecen aislados por instalación, cuenta y rol y se recuperan al ingresar con la cuenta original. La limpieza de los datos del sitio elimina las copias y el historial de la cola.

### Panel Principal del Vendedor en ME-VEN-06

La consulta desconectada deriva de la copia vigente la cantidad de ceremonias e inscripciones guardadas y hasta tres próximas ceremonias por página, con el reloj de Bogotá. La interfaz identifica el momento de sincronización. Los estados financieros, historiales y recibos requieren el servidor. Los accesos a la cola aplican un filtro sin modificar los UUID.

## Estado en ME-ADMIN-FINAL

El manifest y el Service Worker instalan una interfaz pública de desconexión y conservan únicamente cuatro recursos públicos. Las respuestas API y las páginas autenticadas quedan fuera de Cache Storage. Desde la versión 6, una navegación relee el documento en la red. Al sustituir un worker anterior, avisa a la página. La página adopta la compilación publicada cuando no hay un diálogo abierto ni campos modificados. Esa recarga no borra IndexedDB ni la cola. Un JavaScript que ya no está en el HTML vigente no debe ejecutar la aplicación anterior.

El Administrador puede guardar una copia de hasta 25 eventos y 25 paquetes activos, y seis indicadores agregados, con fecha de sincronización y vigencia de 24 horas. La consulta se muestra únicamente en la sesión que la sincronizó. Al iniciar el navegador sin red se abre la pantalla pública. La consulta privada requiere restablecer la sesión en línea.

`PanelOperativo` muestra conectividad mediante el estado de red y una consulta a Laravel. El Administrador prepara automáticamente su copia al iniciar una sesión elegible y la renueva al cumplir seis horas de antigüedad si Laravel está disponible. El popover muestra la última actualización, la vigencia y el control de sincronización manual. Si una actualización automática falla, espera 15 minutos antes de reintentar. Los demás roles conservan el alcance de copia y escrituras autorizado en este contrato.

IndexedDB usa un identificador de instalación y particiones por cuenta y rol. La copia administrativa se limpia al cerrar sesión. La cola de Vendedor guarda identificadores, revisión de paquete e información mínima del recibo, sin nombres, contraseñas, tokens ni OTP. El cambio de un identificador sin buzón tampoco guarda un código: renueva la sesión actual en el servidor y revoca las demás. Los borradores sobreviven al reinicio y esperan autenticación antes de enviarse. Su eliminación es explícita y exige resolver los abonos que dependan de una venta pendiente.

La persistencia local no cifra el almacenamiento. Quien controla el perfil del navegador puede inspeccionar su IndexedDB, por lo que se restringen los campos y se recomienda una sesión de sistema separada por operador en equipos de uso compartido.

## Restricciones vigentes de Finanzas

Finanzas usa el indicador de conectividad y la pantalla pública de desconexión. Sus consultas y confirmaciones requieren una sesión de Finanzas autorizada y el servicio disponible. El rol carece de copia privada de cartera y cola de confirmaciones desconectadas. En ME-VEN-08D el Service Worker 5 activa la caché pública después de completar la descarga y preserva IndexedDB. La revalidación comercial sigue a cargo de Laravel.

## Instalación y consulta acotada

- Entregar por HTTPS e incluir un manifest válido con identidad estable, URL de inicio, alcance, modo de presentación e iconos adecuados. Verificar instalación y apertura desde el sistema operativo en Android e iOS.
- Vendedor consulta únicamente el subconjunto que el servidor autorizó y que el dispositivo sincronizó previamente. Mostrar fecha de actualización, estado de conexión y aviso cuando falte una copia o esté vencida.
- Diseñar y revisar el Service Worker antes de activarlo. Cachear únicamente recursos públicos de la interfaz mediante una lista explícita y versionada. Excluir de Cache Storage todas las respuestas autenticadas. El uso offline se limita a los campos autorizados y borradores guardados en IndexedDB. Las galerías privadas requieren conexión.

## Borradores, cola y sincronización

- Guardar borradores de venta y recibos provisionales en IndexedDB, con separación por identidad y dispositivo o instalación. Los borradores deben identificarse como pendientes y sobrevivir a un reinicio de la app dentro de la política de retención aprobada.
- Cada envío genera un `operation_id` UUID estable para todos sus reintentos. Laravel valida la sesión y los permisos vigentes, aplica una restricción única en el ámbito de la operación y registra el resultado junto con el cambio dentro de una transacción. Un reintento con el mismo contenido recupera el resultado original. Si el identificador llega con datos distintos, la API devuelve un conflicto.
- Validar en Laravel precios vigentes, permisos y pertenencia de los datos, importes, referencias y comprobantes del recibo. Los cambios de precio o permisos, duplicados y datos inconsistentes requieren resolución explícita.
- Un abono capturado offline es un borrador o envío local. El recibo oficial requiere registro en Laravel. Confirmar el recaudo es una acción posterior de Finanzas.
- Mostrar estados visibles de **borrador**, **pendiente**, **sincronizando**, **sincronizado**, **error recuperable** y **conflicto**, con una acción clara para los estados que requieren intervención.
- Reintentar al reconectar o al volver a abrir la aplicación con sesión válida solo cuando la operación ya fue confirmada por el usuario y su estado admite reintento. La sincronización en primer plano coordina pestañas y limita los reintentos. El resultado incierto se recupera con el UUID original desde Operaciones pendientes. Background Sync queda como posibilidad sujeta al contrato y a pruebas propias.

## Protección de datos y aceptación

- Guardar solo los datos operativos imprescindibles, con vencimiento y limpieza explícitos. Evitar credenciales, tokens de sesión o copias amplias de información privada en la cola local.
- Al cerrar sesión o cambiar de usuario, aislar de inmediato las copias y borradores de esa identidad y aplicar la política de eliminación. Los borradores pendientes se conservan dentro de la política inicial aprobada en ME-ADMIN-FINAL. Si expira la sesión, detener los envíos y exigir autenticación para reanudarlos.
- Revisar el comportamiento en equipos compartidos, pérdida de dispositivo, limpieza de datos del navegador y cambios de permisos. IndexedDB conserva datos operativos autorizados y Laravel sigue siendo la autoridad de sesión, permisos y confirmaciones.
- Probar en dispositivos reales con Chrome en Android y Safari en iOS. Cubrir instalación, apertura, red intermitente, reinicio, sincronización manual, reenvío idempotente, conflictos, cierre y cambio de cuenta, pagos provisionales y ausencia de galerías privadas offline.

Referencias técnicas para la fase de implementación. [Web App Manifest](https://www.w3.org/TR/appmanifest/) · [Background Sync](https://wicg.github.io/background-sync/)

## Recuperación de Taller en línea

Taller no opera sin conexión. Antes de enviar una escritura, guarda en `localStorage` la ruta, la intención, el contenido operativo y una descripción, separados por cuenta y destino. No guarda credenciales ni el token CSRF. Si no puede guardar, no envía.

Sin conexión no se envía ni se encola: la pantalla dice que no quedó registrado, conserva los campos y la persona decide cuándo volver a enviar; recuperar la red no envía nada. Si la solicitud ya pudo llegar al servidor, la operación queda incierta. Su resumen identifica acción, artículo, cantidad, contexto y momento, y cerrar sesión con pendientes pide confirmación.

Tras recargar, la operación aparece como incierta: se puede comprobar la constancia o repetir la misma intención, y no se admite otro contenido en ese formulario hasta resolverla. La copia se borra al conocer un resultado definitivo o con «Dejar de comprobar». No caduca, no se borra al cerrar sesión y no viaja a otro dispositivo: en un equipo compartido, quien acceda al almacenamiento del navegador puede leer ese resumen. La conservación sigue pendiente de decisión. La evidencia está en [ME-TAL-F3](../engineering/ME-TAL-F3.md#recuperación-tras-recarga).

## Recuperación de Finanzas en línea

En F1 el panel y las consultas revalidan la sesión y leen en línea. La búsqueda privada, selección y posición permanecen en memoria por cuenta y entrada. Tras recarga se recuperan solo criterios públicos. Las reglas de intención y recuperación especializada siguientes siguen como objetivos de F2–F3. No se autoriza copia, cola, almacenamiento local de intenciones ni sincronización financiera en segundo plano.

- Distinguir falta de red, servicio inaccesible y pérdida de autorización. En frío sin conexión conservar apertura pública. Con sesión abierta, detener operaciones y descargas, señalar información desconocida o desactualizada y revalidar cuenta, rol y datos antes de reanudar. No usar la copia de Vendedor aunque la cuenta sea multirrol.
- Conservar campos recuperables únicamente en memoria de la misma sesión. Antes del envío fijar una intención y UUID. Ante timeout o respuesta perdida, consultar el estado autorizado y ofrecer solo un reintento manual idéntico cuando aún se conserve la intención. No reenviar al recuperar red o foco.
- Tras recarga o reinicio, buscar el recibo y comprobar confirmador y hora. Si un gasto desaparece de pendientes, solicitar verificación del registro a Administración. No deducir pago de su ausencia. Al revocar o cambiar cuenta, descartar resultados, entradas y selecciones, cancelar lecturas y no aceptar respuestas de la identidad anterior.
- Los casos [FN16, FN19, FN24 y FN25](ME-FINANZAS.md#matriz-de-aceptación) documentan la prueba exigida. La consulta individual de pagos tras el reinicio permanece pendiente en la pregunta 30.

### Recuperación de pagos verificada en F3

El pago de gasto conserva la intención en memoria del panel por cuenta y gasto. Tras un corte se lee el pendiente exacto. Si sigue igual, solo un gesto explícito repite el mismo cuerpo. Si cambió la revisión, se exige otro cotejo con otra intención. Si ya no figura, la misma intención puede recuperar la constancia propia y, sin ella, se pide verificar con Administración. Sin red o con el servicio caído se retiran operación y exportación y al volver no se reenvía ni se descarga nada. No hay cola, copia, UUID, cuerpo, constancia ni cartera en almacenamiento web. La exportación de corte o informe se descarta si cambian la cuenta, los filtros o la conexión antes de generarla. [Matriz F3](ME-FINANZAS.md#entrega-de-me-fin-f3).

### Recuperación verificada en F2

El detalle mantiene la intención en memoria del panel, por cuenta y recibo, incluso si la ficha se desmonta durante una caída. La consulta exacta revalida la identidad y lee el estado oficial. Si sigue pendiente, el colaborador revisa y confirma nuevamente de forma explícita con el mismo identificador. Tras salir del panel o reiniciar, vuelve a localizar el recibo y consulta sus datos vigentes. Un fallo temporal de infraestructura conserva la sesión conocida mientras se verifica el servicio y se ocultan los datos que ya no son verificables. La revocación conocida, el cierre o un cambio de cuenta abortan el trabajo en curso y descartan la intención local. Se comprobó la caché pública y el flujo de Vendedor con [la matriz de F2](ME-FINANZAS.md#entrega-de-me-fin-f2). En F4 una versión anterior del Worker, servida de forma controlada como versión 4, se actualizó a la versión 5 vigente. El borrador de Vendedor y su UUID permanecieron. La caché nueva solo contiene la pantalla pública, los iconos y el manifiesto. La emulación de red por pestaña volvió a abrir una página en blanco, el mismo límite ya registrado en F2. [Cierre](../engineering/ME-CLOSE-FIN.md).
