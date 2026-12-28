# Identidad y temas de MasterExpress Control

## ME-REG-DESIGN-02

Un estado operativo se lee completo, en una sola línea, con su icono a tamaño estable. Obligación: no partir palabras ni comprimir el indicador para caber en una columna. Alcance: tablas y fichas de todos los roles. Excepción: una frase larga, como una explicación, puede ocupar más de una línea; un estado corto como «Por verificar» o «Confirmado» no. Ejemplo: la columna de estado de Recaudos toma el ancho de su contenido y, si la ventana no alcanza, el listado pasa a la tarjeta ya existente. Comprobación: medir que el indicador tiene una sola línea, que el icono conserva su tamaño y que la página no desborda en escritorio y en móvil. El estado general de una tarjeta va arriba a la derecha (`EncabezadoTarjeta`). Las demás etiquetas van juntas y centradas bajo los datos (`GrupoEtiquetas`).

## ME-REG-DESIGN-01

Toda propuesta visual presentada por el asesor que el propietario acepte explícita o implícitamente se convierte en una referencia obligatoria para la implementación y las revisiones posteriores de todos los roles, incluidos los futuros.

Conserve la composición, la jerarquía, la distribución, el estilo, los componentes, las acciones y el comportamiento adaptable de la referencia. Justifique por escrito cualquier desviación material y obtenga la aprobación del propietario antes de incorporarla.

Use un encabezado por sección y una acción principal por contexto. Agrupe acciones secundarias relacionadas. Etiquete importes, cantidades, fechas y estados y alinee las cifras tabulares donde se comparen, con encabezado y valor centrados entre sí. Use iconos familiares, centrados en controles de altura equivalente. Reserve los controles de solo icono para acciones inequívocas con nombre accesible y ayuda contextual. Compruebe el retorno de foco, el ajuste con teclado móvil y la legibilidad sin hover.

Las métricas que abren una tarea llevan al listado o al filtro correspondiente. En el Panel Principal del Vendedor, las ceremonias y el trabajo por atender comparten jerarquía y se apilan en móvil. Las tarjetas de próximas ceremonias muestran hasta tres registros por página y usan altura natural. Ventas y Recibos conservan sus propios filtros y permiten cambiar de pestaña con las flechas del teclado.

El icono de ayuda contextual queda inmediatamente a la derecha del título, centrado con esa línea y con una separación horizontal breve. No aumenta el alto del encabezado, no abre una fila propia en condiciones normales y no separa el título de la descripción. El título puede partirse cuando no cabe; la ayuda sigue unida a su última palabra. La superficie táctil conserva 44 px sin cubrir otras acciones ni el texto, y el foco de teclado sigue visible. Esta relación aplica a los roles existentes y a los futuros.

Diseñe desde móvil con objetivos táctiles de 44 px según el estándar del proyecto. Reutilice los componentes de `apps/web/src/shared` antes de escribir clases en una pantalla:

- **Botones.** Miden al menos 44 px. En teléfono ocupan todo el ancho con el texto centrado. Si dos no caben, se apilan. En tarjetas de una misma fila quedan a la misma altura.
- **Búsqueda y filtros.** `panel-filtros` y `panel-busqueda` ponen la etiqueta arriba y alinean botón y campo. Cada campo tiene etiqueta visible y un ejemplo que empieza por «Ejemplo:» o dice qué dato sirve.
- **Métricas.** `Metrica` y `ListaMetricas` centran el nombre sobre la cifra. La seleccionada lleva borde dorado, fondo suave y `aria-pressed` o `aria-current`. La alerta usa icono y color de aviso. No use el dorado para alertar. Una cifra que se elige dice debajo qué cuenta. `sinDato` reemplaza la raya cuando se sabe por qué falta el valor.
- **Pestañas.** `Tabs` y `SelectorVistas` comparten aspecto, llevan icono Lucide y muestran la selección con fondo dorado. En un filtro, `cantidad` dice cuántos resultados trae cada opción.
- **Tablas.** `TablaAdaptable` centra encabezados y valores. Si no caben, cada fila pasa a tarjeta con el nombre a la izquierda y el valor a la derecha.
- **Movimiento.** Las transiciones duran cerca de 150 ms y confirman pasar, pulsar, seleccionar o cambiar de vista. Se suspenden con movimiento reducido. `aparece` acompaña el cambio de sección, cifra o filtro; `confirma`, un guardado con éxito, y `plegable`, el abrir y cerrar de un `details`.

 En teléfono, tableta y escritorio inspeccione alineación, espaciado, iconos, jerarquía y reflujo con texto al 200 %, nombres largos e importes altos. Compruebe foco visible, teclado, contraste y restitución del foco en controles, menús y diálogos. Inspeccione las superficies renderizadas en Claro, Oscuro y Sistema, incluidas la cabecera y la barra lateral o el menú móvil. Reutilice búsqueda automática, filtros contextuales y paginación donde el recorrido lo requiera. El control geométrico y la comparación visual se registran por separado según [ME-REG-QA-01](STANDARDS.md#me-reg-qa-01).

### Composiciones operativas del Administrador

- **Mi perfil.** La pestaña Información personal permite guardar nombres y apellidos. Si la cuenta tiene identificador sin buzón, la acción se llama Cambiar identificador y no pide un código. En los demás casos permanece Cambiar correo. Seguridad de acceso pide solo la contraseña nueva cuando la prueba de identidad del ingreso sigue vigente. Si caducó, una confirmación aparte renueva la prueba y no se mezcla con la contraseña nueva. El cambio voluntario de contraseña o de identificador conserva una sesión renovada y se confirma en la misma vista. Los botones outline y ghost usan el texto semántico del tema. Los botones link usan el acento interactivo. Los controles deshabilitados usan las superficies y los textos atenuados del tema.
- **Cuenta y temas.** En la cabecera operativa, muestre el nombre, el rol y el menú de cuenta. El mismo botón abre Mi perfil y Cerrar sesión por tacto o teclado. Vuelva al ámbito previo al regresar de Mi perfil. Compruebe foco, Escape, nombres largos y textos legibles. Sidebar, menú móvil, campos y superposiciones usan los tokens semánticos en Claro, Oscuro y Sistema. Verifique selección, contraste y persistencia ante ambos temas del sistema.
- **Ámbitos relacionados.** Un filtro de institución, evento o ceremonia usa un selector nativo con el nombre legible y conserva el identificador en el servidor. El evento se distingue por fecha, lugar e institución porque no tiene una columna de nombre. Al cambiar un filtro superior se limpia la selección inferior incompatible. Los tres filtros son opcionales.
- **Fechas civiles.** Use `CampoFecha` en todos los roles, por decisión del propietario. La fecha se lee «16 de abril de 2027», se elige en un calendario y se envía como AAAA-MM-DD. Respeta los límites del rango, permite limpiar y se maneja con el teclado. No use el selector nativo de fecha. Las horas conservan el control nativo.
- **Solicitud institucional.** El detalle separa datos de la institución, representante y una secuencia de estados que identifica decisión, correo, activación y acceso. El rechazo presenta la institución y el motivo obligatorio. El aspecto de entrega requiere evidencia del proveedor.
- **Ceremonia.** Una ceremonia visible por vez con selector compacto en teléfono y panel derecho desde tableta. El lugar y el responsable particulares aparecen en la ceremonia cuando el esquema los habilita. Las acciones abren los datos relacionados con su contexto aplicado.
- **Vinculación de cuentas.** Alinee avatar, identidad y estado. Presente institución, evento, ceremonia, programa y fecha con etiquetas independientes. Distinga la gestión de inscripciones de los cambios de cuenta.
- **Asignaciones de vendedores.** Comience en programación activa y conserve una consulta de historial. Muestre ámbito, totales de la consulta y vendedores por inscripción. Use una confirmación para asignar o retirar.
- **Paginación.** Use el control compartido para listados operativos. Presente el rango que devuelve Laravel y conserve indicadores y totales agrupados en la misma pantalla.

## Identidad

- Se usa el logotipo del sitio corporativo (`assets/img/logo.png`), ya incorporado como `apps/web/public/master-express.png`. Ambos archivos tienen el mismo SHA-256.
- La hoja `assets/styles.css` del sitio corporativo aporta tinta `#16181D`, papel `#FBFAF7`, neutros oscuros `#121417` y `#1B1E23`, y dorados `#9A6B34` y `#E7C797`. En Claro, el dorado #B48338 identifica la marca y las acciones principales, con tinta #16181D en los botones. Los textos interactivos usan #8C602A sobre superficies claras y los acentos usan #E9D8BF. El fondo es #FBFAF7 y las tarjetas, los desplegables y los bordes conservan sus neutros.
- Las variantes de interfaz y los colores de estado son una propuesta provisional.

## Tipografía

Inter es la familia de interfaz para cuerpo, encabezados y controles. `--font-interfaz` define `Inter, Arial, sans-serif` y alimenta los alias `font-body` y `font-heading` de Tailwind. Se conservan la escala existente y los pesos 400 para contenido, 500 para etiquetas, 600 para énfasis y 700 para títulos e indicadores. Los indicadores usan `tabular-nums` para alinear las cifras.

La auditoría anterior al cambio encontró Inter renderizada desde Google Fonts en Chrome y Arial cuando se bloqueó esa red, aunque `getComputedStyle` seguía declarando Inter. DM Sans cubrió las muestras de texto del acceso y midió cerca de Inter en las etiquetas de 14 px. Se conservó Inter por continuidad con las vistas aprobadas, su legibilidad a tamaños de interfaz y sus cifras tabulares.

Se sirve un solo WOFF2 latino variable de Inter v20 desde el mismo origen, con precarga y `font-display: optional`. Si el archivo no está disponible al pintar, se conserva el fallback durante esa navegación para evitar un salto tardío. El archivo original procede de [Google Fonts](https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2) y se distribuye con [su licencia OFL 1.1](../../apps/web/public/fuentes/inter-OFL.txt). Las plantillas de correo heredadas conservan su tipografía propia.

## Tokens semánticos

| Uso | Tokens CSS |
| --- | --- |
| Página, tarjetas y contenido en portales | `background`, `foreground`, `card`, `card-foreground`, `popover`, `popover-foreground` |
| Texto de apoyo y superficies atenuadas | `muted`, `muted-foreground` |
| Información operativa | `info`, `info-suave` |
| Acciones, enlaces y selección | `primary`, `primary-foreground`, `interactivo`, `primary-suave`, `primary-suave-foreground`, `secondary`, `secondary-foreground`, `accent`, `accent-foreground` |
| Bordes, campos y foco | `border`, `input`, `ring` |
| Éxito, advertencia, error y acción destructiva | `exito`, `aviso`, `error`, sus variantes `-suave`, `destructive`, `destructive-foreground` |
| Marca y navegación | `marca-placa` y familia `sidebar-*` |

Los tokens se aplican en `html`. Menús, selectores y diálogos de Radix heredan la misma paleta cuando montan su contenido en portales. Las reglas locales del panel ajustan distribución, selección activa y foco. Los estados combinan texto con indicadores visuales.

## Preferencia de tema

- `ProveedorTema` monta una instancia de `next-themes` sobre toda la app usando la dependencia ya instalada. `SelectorTema` reutiliza el menú de radio shadcn/Radix en el acceso y la cabecera de ambos paneles.
- El botón de 44 × 44 px muestra un sol, una luna o un monitor según la preferencia elegida. El botón anuncia el modo y ofrece una ayuda al pasar el puntero en escritorio. El menú usa texto, iconos e indicador de selección, con navegación por teclado y retorno del foco al cerrar con Escape. Los tooltips compartidos se muestran al pasar el puntero o al recibir foco visible. El retorno automático del foco desde un menú conserva el foco sin volver a mostrar el tooltip.
- Claro y Oscuro fijan la apariencia. Sistema es el valor inicial y sigue los cambios de `prefers-color-scheme` en vivo. La clave visual `theme` conserva `light`, `dark` o `system`, incluidos los dos valores del control previo.
- El inicio de `index.html` establece la clase `dark` y `color-scheme` antes de cargar React. Si el servidor entrega una política CSP restrictiva, debe autorizar ese script por hash o nonce. El tema se aplica sin remontar el proveedor de sesión. Las transiciones CSS se suspenden durante el cambio de tema para aplicar los nuevos colores en el mismo ciclo de renderizado.

## Acceso unificado

El acceso usa un marco compartido para el ingreso, la recuperación, el restablecimiento y la selección de panel. Desde 1024 px, una tarjeta de hasta 960 px ubica la marca a la izquierda y el contenido a la derecha. La separación es curva desde 1024 px, independientemente del dispositivo de entrada. En pantallas más estrechas, la marca pasa a una cabecera con borde inferior recto y la tarjeta queda en una columna de hasta 576 px.

La composición se conserva en ambos temas. Claro combina marfil con neutros cálidos y Oscuro usa fondo #121417 y tarjeta #1B1E23. El dorado #B48338 define el relieve y el borde del panel. En Claro, la acción principal del acceso usa ese dorado con texto #16181D y los enlaces usan #8C602A. El logotipo original conserva su placa marfil y lleva el descriptor «Cada ceremonia, organizada de principio a fin.». La trama de puntos y la iluminación radial son estáticas y se limitan al fondo exterior.

El formulario mantiene las etiquetas persistentes, el foco visible y las zonas táctiles de al menos 44 px. El enlace de recuperación está debajo del campo de contraseña. «Mantener sesión iniciada» comienza desmarcada. Los avisos de error, advertencia, información y confirmación combinan icono, texto y tokens semánticos. Las transiciones de los controles respetan la preferencia de movimiento reducido.

## Registro público

«Soy graduando» abre /registro/graduando y «Soy institución» abre /registro/institucion. Ambas vistas usan el marco de acceso. Validan los campos por paso, conservan los valores al retroceder y permiten editar cada apartado desde la revisión.

- Graduando incluye datos personales, contraseña y verificación por correo. Al continuar con los campos de acceso válidos se solicita el código una vez para el correo indicado. Se enmascara el destino, se enfoca el campo del código y el reenvío respeta la espera del servicio. El documento es opcional. El selector ofrece Cédula de ciudadanía o Tarjeta de identidad y conserva el número como texto con dígitos del 0 al 9. [Flujo de registro y portal](ME-REG1B.md)
- Institución incluye tipo (Colegio o Universidad), razón social, NIT, sede y datos del representante. El NIT se conserva como texto con dígitos del 0 al 9 y admite un guion entre dos grupos. Una cuenta nueva verifica el correo y envía una solicitud pendiente. Una sesión ya iniciada usa su correo, no crea otra cuenta y no cambia los roles. La confirmación dice que la solicitud fue recibida y está pendiente de revisión. La contraseña del representante nuevo se define en `/activar-institucion` después de la aprobación. El portal consulta la programación de la institución y la sede de su vínculo activo.
- El documento y el NIT son datos declarados. La aprobación administrativa ocurre en el servidor. Los datos que aún están en el formulario se descartan al salir. El resumen oculta la contraseña y parte del número del documento.

### Decisiones pendientes con Ernesto

- Confirmar si se necesita el documento del graduando, con qué finalidad y en qué momento se pide. Definir cómo se autoriza la vinculación con la ceremonia.
- Confirmar los datos mínimos, la verificación de representación institucional y el procedimiento que seguirá el administrador autorizado para aprobar o rechazar una solicitud.
- Acordar habilitación de cuentas, permisos aplicados en servidor, notificaciones, conservación de datos, auditoría y protección contra abuso antes de habilitar envíos.

## Estructura y componentes

- `PanelOperativo` comparte el encabezado, el perfil y la navegación. El Administrador conserva sus vistas internas y el Colaborador mantiene las rutas `/ColaboradorDashboard` y `/RegistroGraduando`.
- El portal de Graduandos reutiliza la cabecera, la navegación y el selector de tema del panel. Inicio informa que la vinculación a ceremonias requiere autorización aparte. Mi perfil muestra el nombre, el correo y el estado de verificación de la sesión. El menú de cuenta permite abrir el perfil y cerrar sesión. Sin vinculación solo se ve el estado de la cuenta y qué sigue. Con vinculación, sus ceremonias y sus datos de graduación, sin buscador ni filtros.
- La navegación lateral permanece visible desde 1024 px. En anchos menores, `Sheet` abre el menú, confina el foco y lo devuelve al activador al cerrar. La sección activa se marca con texto, indicador visual y `aria-current`.
- `IndicadoresPanel` presenta las métricas de ambas pantallas con una lista de definiciones. Las tarjetas se distribuyen en dos columnas en móvil y cuatro a partir de 640 px.
- Los estados del panel indican en texto si hay una consulta en curso, un error recuperable o una lista vacía. El detalle del Colaborador usa los mismos tokens globales para los estados y conserva el texto que distingue cada estado.
- La estructura incluye un enlace de salto, foco visible, controles principales de 44 px y soporte para la preferencia de movimiento reducido. La página permite ampliar con zoom.

## Reutilización de interfaz por rol

El cambio de contraseña de Mi perfil presenta la reautenticación en un diálogo con formulario. Al cancelar vuelve al botón de actualización. Si Laravel rechaza reutilizar la contraseña vigente, devuelve el foco al campo de contraseña nueva y muestra el motivo allí.

- Reutilizar `PanelOperativo` para cabecera, menú de cuenta, selector de tema y navegación adaptable. Usar `panel-portada` para la bienvenida y `portal-encabezado` para las secciones interiores.
- Usar `AlertDialog` para confirmar operaciones sensibles. Preservar el foco, Escape, el desplazamiento interno y el retorno al activador. Las ayudas deben ser alcanzables por teclado y toque.
- Usar `CampoContrasena` con un control de visibilidad por campo y un valor de `autocomplete` pertinente. Mostrar los errores junto al campo y mantener el pegado habilitado.
- Aplicar búsquedas y filtros automáticamente. Mostrar carga, error recuperable y vacío según el estado de la consulta. Usar fechas como «30 de noviembre de 2026» y horas como «30 de noviembre de 2026 a las 2:45 p. m.».
- Usar `DatosCuentaPortal` cuando la vista presenta nombre, correo, verificación y recuperación de la cuenta. Cada portal determina la verificación con los datos que tiene autorizados. La programación institucional y la vinculación del Graduando conservan vistas propias porque representan procesos distintos.
- Componer estados con los componentes y tokens existentes. Mostrar carga, vacío y error cuando la vista consulta datos. Conservar el foco al navegar y comprobar cada consumidor afectado con teclado, temas, texto largo, móvil y zoom al 200 %.

## Alcance pendiente

Las tarjetas y los badges de Panel Principal, Eventos, Gastos y Resumen Financiero usan pares semánticos para texto, iconos y superficies. Los controles de Eventos reutilizan los diálogos existentes, con confirmación de cancelación y acciones de 44 px. La cobertura específica de la fase se registra en [ME-OPS2A](ME-OPS2A.md). Queda pendiente la evaluación integral de WCAG 2.2 AA del producto.

Las capacidades sin conexión se rigen por el [alcance PWA aprobado](../product/ME-PWA.md).

## Composición del Administrador en ME-ADMIN-VISUAL-LOCAL

Estos contratos aplican [ME-REG-DESIGN-01](#me-reg-design-01) en la aceptación local. Los encabezados usan título, descripción y acción primaria cuando corresponde. Las superficies, el foco y los estados reutilizan los tokens semánticos de la identidad en Claro, Oscuro y Sistema. Las acciones compactas tienen etiquetas accesibles, ayudas por puntero o foco y un área táctil de 44 px. Los listados usan filtros automáticos y paginación según su contrato Laravel.

| Vista | Composición |
| --- | --- |
| Mi perfil | Tarjeta superior con avatar de iniciales, nombre, correo y rol. Pestañas Radix para información personal y seguridad, con un solo panel visible. Seguridad muestra Nueva contraseña y Confirmar contraseña con visibilidad y validación inmediata. Actualizar contraseña abre un diálogo contextual con la contraseña vigente y el control de visibilidad. Laravel reautentica, comprueba la diferencia, invalida la recuperación anterior y revoca las sesiones. La recuperación desde el perfil conserva su diálogo. |
| Cuentas internas | Encabezado con Crear cuenta. Totales globales de Laravel, filtros compactos y una tarjeta por cuenta con identidad, estado, rol, acceso y alta. Tres iconos en un pie separado. Edición y solicitud de correo en un diálogo, gestión de acceso en secciones. |
| Registro de actividad | Filas con icono de operación, acción, actor, rol histórico cuando existe, entidad, fecha y resultado. El detalle abre en diálogo y la paginación la controla Laravel. |
| Panel principal | Los seis indicadores conservan sus diálogos. Los pendientes se agrupan en una lista acotada con cantidad, icono, explicación y destino filtrado. Conectividad se mantiene junto al tema. |
| Eventos y ceremonias | Tarjetas con institución, programación, lugar disponible, estado y cantidad de ceremonias. Dos columnas cuando hay ancho. El detalle separa el evento y muestra una ceremonia a la vez, con selector a la derecha y selector compacto en teléfono. |
| Paquetes | Cabecera de tarjeta con nombre, estado y precio. Componentes en el cuerpo y controles compactos en el pie. Su detalle conserva los componentes completos. |
| Solicitudes institucionales | Tarjetas con institución, representante, correo, sede disponible, fecha y estado. El detalle agrupa institución, representante y decisión, con activación y comunicación por separado. |
| Asignaciones comerciales | Los selectores de institución, evento y ceremonia acotan las inscripciones. La selección de vendedor se presenta junto al contexto de atención. La confirmación identifica a las dos personas y la programación. |
| Vinculaciones | Tarjetas de graduandos con documento autorizado, inscripciones y cuenta vinculada en bloques diferenciados. La operación requiere elegir la cuenta y confirmar el objetivo. |
| Gastos | Encabezado con Registrar gasto. Totales generales autoritativos y tarjetas con concepto, categoría, importe, fecha, contexto, estado de pago y acciones. |
| Resumen financiero | Período sobre la tarjeta destacada de Resultado de caja. Debajo se agrupan ingresos, cartera, gastos y operación. Accesos visibles a conciliación y reportes. |
| Datos | Graduandos distingue datos personales de inscripciones. Reportes y Exportar a Excel comparten selector visual, filtros, resumen, resultados y descarga. Comunicaciones separa avisos institucionales de verificación y acceso. La entrega se muestra únicamente si existe un estado de entrega. Papelera ofrece listado, búsqueda, filtros por fecha, paginación y restauración de paquetes. La elegibilidad de graduandos para baja todavía requiere decisión. |

## Cierre funcional del Administrador maestro

- Conservar la composición aprobada del Panel Principal. En el detalle de eventos, la tarjeta general presenta institución, sede o ámbito, fecha, lugar, estado, responsable operativo y totales con etiquetas separadas. Editar evento y Cancelar evento van en el encabezado de esa tarjeta según disponibilidad.
- Seleccionar una ceremonia a la vez, a la derecha en escritorio y con lista compacta en móvil. Mostrar aparte el nombre, horario, datos particulares, inscritos y programas derivados. Editar ceremonia, Gestionar graduandos y Gestionar asignaciones son acciones de icono con etiqueta accesible, ayuda y superficie de 44 px. Gastos e informe quedan en un menú. El regreso reabre el mismo evento y ceremonia.
- En Gestión, Instituciones activas lista instituciones con aprobación registrada. La ficha muestra sedes, representantes, estado de acceso, eventos activos y graduandos inscritos. Las consultas de programación y graduandos abren su filtro institucional.
- Para crear paquetes, mostrar «Usa una referencia única. Ejemplo: PREMIUM001.» y ofrecer una sugerencia editable. Laravel confirma la unicidad, incluida la de las referencias históricas. Papelera restaura el paquete como inactivo.
- En Cuentas internas, conservar tarjetas y contadores. Administrar acceso agrupa rol y permisos, estado, sesiones iniciadas, contraseña temporal y recuperación por correo. La credencial emitida muestra titular, rol, correo, acción mostrar u ocultar, copiar y Finalizar. La sección Contraseña temporal informa si el cambio sigue pendiente y la fecha de la última actualización auditada cuando existe.
- Usar Sonner para confirmar operaciones ordinarias durante aproximadamente cuatro segundos con cierre manual. Las confirmaciones sensibles se presentan antes de ejecutar. Mantener errores críticos visibles y ubicar la validación junto al campo cuando el error corresponde a un dato editable.
- En Taller, por debajo de 922 px de ancho la confirmación es una franja bajo la cabecera que empuja el contenido y permanece hasta cerrarla, anotar otra cosa o cambiar de pantalla. En escritorio se mantiene Sonner. El aviso dice qué se hizo, con qué prenda, cuántas y para quién. El comprobante solo aparece en Historial, con ese nombre.
- Un contador vacío muestra «Vacío», nunca una cifra de ejemplo. Un conteo con campos vacíos o en cero se confirma nombrando cada uno.

## Composición del Vendedor hasta ME-VEN-04

El Vendedor comparte `PanelOperativo`, navegación adaptable, tema, conexión y Mi perfil con los demás roles. El Panel Principal incluye la próxima ceremonia y los accesos rápidos. Ceremonias, Graduandos y Catálogo de paquetes tienen listados filtrables y fichas. Las rutas no cambian por el nombre visible. Atender una inscripción o seleccionar un paquete conserva el contexto de la venta. El registro rápido permanece en ese contexto y no registra la venta.

Ventas y recibos abre con un encabezado operativo, Nueva venta, filtros y resultados paginados. Cada venta identifica al graduando con iniciales y nombre, muestra la programación, el paquete histórico, la fecha, el total, el saldo y el estado. La referencia breve queda en segundo plano.

El detalle agrupa identidad, paquete y seis cifras en una superficie compacta. El saldo por recaudar y el máximo para otro abono tienen etiquetas independientes. Registrar abono abre el formulario en contexto. La confirmación muestra a quién corresponde el recibo, el paquete y los datos del pago. Los recibos combinan importe, icono, texto, estado y fechas. Operaciones pendientes separa los borradores locales de los recibos registrados y permite recuperar el resultado de un envío.

Estas composiciones están implementadas y pendientes de aprobación estética. Las consultas de la copia privada, los indicadores consolidados y los cambios posteriores del Vendedor se documentan en [ME-VENDEDOR](../product/ME-VENDEDOR.md).

En ME-VEN-08C, Nueva venta reúne graduando, paquetes y pago inicial en una pantalla. Catálogo usa dos acciones con texto, Ver detalle y Agregar paquete. Ventas y recibos conserva un solo destino y separa las pestañas Ventas y Recibos. El total de la venta y el subtotal de cada línea se muestran por separado. Un abono registrado no se presenta como recaudo confirmado.

## Composición del Panel Principal en ME-VEN-06

El encabezado operativo alinea el saludo y la acción de venta. La primera sección reúne tres métricas de actividad y tres cifras financieras. Las tarjetas enlazadas ofrecen un solo foco visible por indicador. La programación y las operaciones por atender forman dos columnas cuando hay ancho y se apilan en teléfono. La ficha compartida de ceremonia conserva sus datos etiquetados y devuelve el foco al botón que la abrió.

Las filas de atención separan dispositivo y servidor. Enlazan a listados con filtro visible. La cartera agrupa los tres importes complementarios con ayuda breve. En la desconexión se muestra la hora de la copia y solo las métricas que la copia puede respaldar. La composición reutiliza Inter, los tokens semánticos, Lucide y los tres temas del panel. La aceptación visual corresponde al propietario.

## Revisión de composición de Finanzas

La [especificación visual y sus identificadores](../product/ME-FINANZAS.md#referencias-de-diseño) y el [visor F0](../product/finanzas-f0.html) rigen F1 con los tres ajustes aprobados. La referencia de construcción y la aceptación del producto se registran por separado. Para tablas, verificar tanto el ancho de ventana como el disponible después del lateral y de ampliar texto. Si no caben las columnas, pasar a tarjetas conservando encabezados accesibles. Registrar versión y aprobación del propietario por vista, estado y composición compartida. Aplicar ME-REG-DESIGN-01 a cada referencia aprobada y obtener aprobación previa de desviaciones materiales justificadas, incluidas las de orden, navegación, acciones o comportamiento adaptable.

Distinguir cantidad de tareas e importe con etiquetas y jerarquía. Una cifra enlazada conserva la misma población y criterio temporal en destino. Identificar el dato desconocido sin dibujar un cero. Mostrar el momento que explica cada valor y la hora de la última respuesta válida. Conservar el detalle y sus acciones vigentes hasta disponer de su reemplazo comprobado.

### Confirmar recaudo en Finanzas

R03 mantiene un solo diálogo. Presenta en lenguaje de trabajo el importe, el graduando, el medio, la referencia y la venta. Comenzar el foco en Cancelar. En móvil, ambos controles aprovechan el ancho y deben admitir texto ampliado y envoltura. E04 anuncia el resultado por comprobar en la ficha. Consultar estado es la acción principal mientras exista incertidumbre. R05 muestra el confirmador y la fecha oficial. [Referencias de Finanzas](../product/ME-FINANZAS.md#referencias-de-diseño).

### Gastos, conciliación e informe en Finanzas

G01 reutiliza la tabla adaptable de recaudos y pasa a tarjetas con etiqueta y valor. G02 separa el dato fijo de la captura y deja una sola acción por estado. Cada acción que sustituye a otra usa su propio elemento, porque reutilizar el nodo puede convertir un clic en envío del formulario y mover el foco fuera del diálogo. G03 dice «Registrar pago» en la acción y aclara que no transfiere dinero. G04 sustituye la captura por la constancia. E05 bloquea los campos con sus valores hasta «Revisar gasto». E11 deja solo el regreso. C01 sitúa la exportación en el encabezado, los filtros en `panel-filtros` y la casilla de solo cartera dentro de una etiqueta de 44 px. La caja negativa muestra signo y explicación en texto. I01 coloca la descarga junto a las fechas y la sustituye por I02 cuando el servidor supera el máximo. El encabezado operativo permite pasar el icono arriba cuando el título no dispone de 10 rem. Comprobar el ancho con `visualViewport` cuando se emula un teléfono, porque el viewport de diseño puede crecer con el contenido. [Entrega F3](../product/ME-FINANZAS.md#entrega-de-me-fin-f3).

### Desviaciones de ME-FIN-05 todavía sin aprobación visual

La base sigue siendo el visor F0. Estas composiciones están construidas y pendientes de revisión del propietario. La referencia estática está en [finanzas-05.html](../product/finanzas-05.html).

- La bienvenida es un diálogo con el nombre, el propósito del rol y la lista de módulos existentes. Se cierra con Comenzar o con Escape.
- La ayuda es un icono compacto junto al título, con superficie táctil de 44 px que no alarga el encabezado, no un texto largo bajo la descripción.
- Recaudos usa tres pestañas sobre los mismos recibos. La ficha separa datos del recaudo y venta relacionada, con los paquetes dentro de esa venta.
- Ventas identifica la fila con el folio y los paquetes. Finanzas muestra cuatro cifras. Vendedor conserva las seis, incluido el máximo.
- Conciliación ordena filtros, cuatro indicadores, desglose de ventas y recaudos, cartera al corte y control de gastos. El resultado de caja no se presenta como utilidad.
- El Panel Principal conserva Por atender y Actividad de hoy, sin el botón Actualizar en el estado vigente y sin la etiqueta de moneda.
