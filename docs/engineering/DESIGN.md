# Diseño de MasterExpress Control

Cómo se ven y se comportan las pantallas de todos los roles. Los patrones aprobados en Taller son la referencia: un rol nuevo empieza por copiarlos. El texto en pantalla y las consultas siguen las [reglas de la web](../../.claude/rules/web.md).

## Reglas

### ME-REG-DESIGN-01

Una propuesta visual que el propietario acepte pasa a ser referencia obligatoria para todos los roles. Conserve composición, jerarquía, componentes, acciones y adaptación. Una desviación material se justifica por escrito y se aprueba antes.

### ME-REG-DESIGN-02

Un estado corto, como «Por verificar», se lee completo en una línea con su icono a tamaño estable. Si la columna no alcanza, la tabla pasa a tarjetas; no se parte la palabra ni se encoge el icono. El estado general de una tarjeta va arriba a la derecha (`EncabezadoTarjeta`). Las demás etiquetas van juntas y centradas bajo los datos (`GrupoEtiquetas`).

## Reglas visibles de todos los roles

Valen para cualquier pantalla, aviso, correo o descarga, en los siete roles. `tests/reglas-visibles.mjs` falla si el código las incumple.

| Regla | Qué se cumple | Con qué |
| --- | --- | --- |
| ME-REG-DESIGN-03 · Indicaciones | El texto dentro de un campo vacío dice qué hacer: «Escribe los nombres», «Busca por folio». Nunca parece un dato ya escrito, como `nombre@correo.com`, ni lleva «Ejemplo:». Su color es más suave que el de lo escrito y se lee en claro y oscuro. | `placeholder`, `indicacion` y el color `--indicacion` |
| ME-REG-DESIGN-04 · Fecha | Un solo campo de fecha. El calendario completo, con «Hoy» y «Quitar fecha», se ve sin desplazarse en cualquier pantalla, también a 360×640 y en horizontal. | `CampoFecha` |
| ME-REG-DESIGN-05 · Hora | Un solo campo de hora, con el reloj al extremo derecho. Se lee «9:00 a. m.» y se elige con el dedo o con el teclado. Viaja como HH:MM. | `CampoHora` |
| ME-REG-DESIGN-06 · Fecha que se lee | «31 de diciembre de 2026» en pantallas, avisos, correos y descargas. AAAA-MM-DD solo viaja y se guarda. En Excel la celda sigue siendo una fecha. | `fechaColombiana`; en Laravel, `isoFormat('D [de] MMMM [de] YYYY')` |
| ME-REG-DESIGN-07 · Avisos | Verde éxito, azul información, ámbar precaución, rojo peligro. Siempre con icono y un texto que dice qué pasó y qué sigue. | `avisar.exito`, `.info`, `.precaucion`, `.peligro`; en la página, `bg-*-suave` o `.aviso-linea` |
| ME-REG-DESIGN-08 · Celular y cantidades | El celular son 10 dígitos exactos: el campo no deja escribir más ni signos, y Laravel y el Excel quitan espacios y +57 antes de validar. Ninguna cantidad acepta negativos. | `CampoCelular`, `CampoCantidad`, `CampoImporte`; en Laravel, `Celular` |
| ME-REG-DESIGN-09 · Botones | Los botones de una misma decisión llenan el ancho de su contenedor y, si no caben, bajan de línea sin desbordar. En las tarjetas de una misma fila van abajo, alineados, del mismo alto y con separación; en celular, a todo el ancho. | `.acciones` y los pies de diálogo; `.tarjeta` en la tarjeta y `.pie-tarjeta` si el pie lleva algo más que botones |
| ME-REG-DESIGN-10 · Lo que quita | Quitar, retirar, suspender, anular, cancelar una graduación, rechazar o no aprobar se confirma con un botón rojo. El botón que abre la confirmación no es rojo de fondo. En toda la aplicación se dice «No aprobar» y «No aprobada». | `peligro` en `ConfirmacionAccion` y `AccionesEnvio`; variante `destructive` |
| ME-REG-DESIGN-11 · Dónde salen los avisos | Abajo a la derecha en todos los tamaños. En celular y tableta, encima de la barra inferior, sin tapar botones. Nunca arriba ni al centro. | `shared/ui/sonner.jsx` y `--barra-inferior` |
| ME-REG-DESIGN-12 · Menú | Cada sección queda a un clic. Los grupos se despliegan y el de la sección abierta se abre solo. Por debajo de 1024 px la barra inferior abre una hoja con las secciones del grupo; si hay más de cinco entradas, las demás van en «Más». Taller es la excepción: cada grupo entra directo a su primera sección y las demás salen como botones dentro de la página. Cada sección tiene su dirección, resiste recargar y se usa con teclado. | `PanelOperativo` con `grupos`; en Taller, `directo` |
| ME-REG-DESIGN-13 · Contraseña y correo | Nadie escribe la contraseña actual para cambiarlos. Contraseña: código al correo actual. Correo: código al actual y luego al nuevo, con aviso al anterior. Se cierran las otras sesiones. Quien perdió su correo lo pide a Administración, que escribe el motivo. | `CambiarContrasena`, `correo-mi-perfil`, `CorregirCorreo` |
| ME-REG-DESIGN-14 · Compras con nombre | Una compra se titula con el paquete y su fecha. El folio va pequeño, como «Referencia para el banco», y no aparece solo en avisos, correos ni botones del portal. | `features/graduandos` |
| ME-REG-DESIGN-15 · Pendientes | Lo que hay por hacer se llama «Pendientes de atención», va de lo más urgente a lo menos y se muestra de cinco en cinco. Rojo «Urgente»: alguien espera algo que ya pagó o se vence un plazo. Naranja «Importante»: alguien espera una respuesta. Azul «Por revisar»: sin prisa. El color siempre lleva símbolo y palabra. Lo que está en cero no sale. | `PendientesAtencion` |
| ME-REG-DESIGN-16 · Páginas | Todo listado que pueda crecer lleva paginador, de 5 o de 10. | `Paginador`; `usePaginas` si la lista ya está completa en el navegador |
| ME-REG-DESIGN-17 · Ayuda «?» | Dice en una frase para qué sirve la pantalla y da hasta tres pasos con los nombres reales de los botones. No menciona lo que ese rol no puede hacer. | `AyudaModulo` y los textos de `bienvenida-rol.jsx` |
| ME-REG-DESIGN-18 · Solo lo que sirve | Si un texto no ayuda a hacer la tarea, se quita. Nada de palabras internas: servidor, transporte, ámbito, vigente, entorno. | |

### El menú de cada rol

| Rol | Grupos |
| --- | --- |
| Graduando | Inicio · Mis fotos · Mis paquetes (Adquiridos, Ver paquetes, Mis pagos) · Mi cuenta (Correo y contraseña, Mis datos, Mi graduación) · Ayuda |
| Administrador | Inicio · Graduaciones (Eventos, Solicitudes, Instituciones, Asignaciones) · Graduandos (Registros, Por unir, Cuentas de acceso, Fotos, Envíos, Mensajes) · Ventas y pagos (Paquetes, Medios de pago, Pagos avisados) · Dinero (Gastos, Resumen) · Taller (Pedidos de prendas, Producción, Bodega, Personas de Taller) · Equipo y datos (Cuentas internas, Reportes, Comunicaciones, Papelera) |
| Finanzas | Inicio · Ventas y pagos (Pagos por verificar, Recaudos, Ventas y cartera) · Dinero (Gastos, Cuentas) |
| Vendedor | Inicio · Vender · Graduaciones (Ceremonias, Graduandos) · Mis ventas (Ventas y saldos, Recibos, Paquetes, Sin enviar) |
| Taller | Inicio · Ceremonias (Próximas, Pasadas) · Producción (Por hacer, Terminadas) · Entregas (Por entregar, Por recibir) · Bodega (Prendas guardadas, Dañadas, Entradas y salidas) |
| Institución | Inicio · Graduaciones (Mis graduaciones, Solicitudes) · Graduandos · Mi institución |

## Patrones aprobados en Taller

Taller se diseñó para una persona mayor que trabaja desde el celular. Las [reglas de sus pantallas](../product/ME-INVENTARIO.md#rediseño-de-las-pantallas-de-taller) tienen el detalle del negocio. Para cualquier rol:

1. **La primera pantalla son las tareas.** Pocas cifras; al tocar una salen debajo sus tareas, de cinco en cinco y de lo más urgente a lo menos. Cada tarea dice qué falta y tiene un botón que lleva al formulario exacto, no a un listado.
2. **Una tarea, un paso.** La cantidad llega propuesta, se revisa y se confirma. Si por dentro son varias operaciones, se guardan todas o ninguna.
3. **Se pregunta lo mínimo.** No pida lo que el sistema sabe ni un lugar cuando solo hay uno.
4. **La confirmación dice qué va a pasar.** Repite acción, cantidad y persona, avisa si no se puede deshacer y empieza con el foco en «Cancelar».
5. **El aviso dice qué pasó:** qué se hizo, con qué, cuántas y para quién. El código del comprobante queda en el historial.
6. **Cuando no se puede, se dice por qué y cuánto sí se puede,** con las cifras que comprueba el servidor.
7. **Nunca se supone un cero.** Un campo vacío se confirma por su nombre. Un contador vacío dice «Vacío».
8. **Las palabras son las del oficio:** «para usar», «separadas», «prenda». Los nombres internos no salen a la pantalla.
9. **Lo cancelado o vencido no suma, pero avisa** qué quedó pendiente.
10. **Volver regresa al mismo lugar.** La sección y el filtro viven en la dirección.

## Componentes

Úselos antes de escribir clases en una pantalla. Están en `apps/web/src/shared`; las clases, en `src/app/index.css`.

| Necesidad | Use | Cómo se comporta |
| --- | --- | --- |
| Marco del rol | `PanelOperativo` | Cabecera, menú de cuenta, tema, conexión y navegación. `cifra` pone un número junto a una entrada, con su explicación para el lector de pantalla. Lateral fijo desde 1024 px, con grupos que se despliegan; menos ancho, barra inferior y hoja. |
| Encabezado | `EncabezadoOperativo` y `AyudaModulo` | Icono, título, descripción y una acción principal. La ayuda va pegada a la última palabra del título, con 44 px que no aumentan el alto ni abren otra fila. |
| Cifras | `Metrica`, `ListaMetricas` | Nombre centrado sobre la cifra. `detalle` dice qué cuenta. Seleccionada: borde dorado y fondo suave. Alerta: icono y color de aviso, nunca dorado. `sinDato` explica por qué falta. |
| Pestañas y filtros de opción | `Tabs`, `SelectorVistas` | Icono Lucide y selección con fondo dorado. `cantidad` dice cuántos trae cada opción. |
| Búsqueda y filtros | `panel-filtros`, `panel-busqueda` | Etiqueta visible arriba, campos y botones a la misma altura. |
| Listados | `TablaAdaptable`, `Paginador` | Encabezados y valores centrados. Si no caben, cada fila es una tarjeta: nombre a la izquierda, valor a la derecha. |
| Estados y acciones | `EstadoOperativo`, `AccionIcono` | El color siempre va con texto. Solo icono en acciones inequívocas, con nombre accesible y ayuda. |
| Confirmar | `ConfirmacionAccion` | Antes de una operación sensible. Foco inicial en «Cancelar» y retorno al botón que la abrió. |
| Avisar | `avisar` | Un solo aviso por operación, unos seis segundos y con cierre. Sale abajo a la derecha, también en Taller. Un fallo que exige actuar queda fijo; un error de dato va junto a su campo. |
| Fecha, hora, dinero, celular, cantidad, contraseña | `CampoFecha`, `CampoHora`, `CampoImporte`, `CampoCelular`, `CampoCantidad`, `CampoContrasena`; en los portales, `CampoValor` (`features/institucion/piezas.tsx`) | Ninguno usa el control nativo del navegador para fecha, hora o número. |
| Plegar | `details` con `plegable` | El resumen completo es la zona táctil. |

`shared/ui` conserva `select`, `table`, `switch`, `radio-group`, `progress`, `avatar` y `scroll-area` para los próximos roles, aunque hoy no se usen. Los filtros actuales usan el `select` nativo con `campo-base`.

## Medidas y adaptación

- Diseñe primero para 390 px. Todo control mide al menos 44 px. En teléfono el botón ocupa el ancho con el texto centrado; si dos no caben, se apilan.
- Una sección tiene un encabezado y una acción principal. Las tarjetas de una misma fila igualan alto y botones.
- Una tabla se decide por el ancho disponible, no por el de la ventana: el lateral y el texto ampliado también cuentan.
- Las transiciones duran cerca de 150 ms y se apagan con movimiento reducido. `aparece` acompaña un cambio de sección o filtro; `confirma`, un guardado.
- Teclado: foco visible, orden lógico, Escape cierra y el foco vuelve al control que abrió. Si el campo contiene un control nativo, use `focus-within`.
- Los pares de texto y fondo cumplen WCAG AA en Claro, Oscuro y Sistema.

## Errores que ya cometimos

| Qué pasó | Cómo se evita |
| --- | --- |
| La opción elegida era correcta para el lector de pantalla y no se veía. | El estilo cuelga de `aria-pressed`, `aria-current` o `aria-selected` y se comparte. |
| El icono de ayuda agrandaba el encabezado o caía a otra fila. | Use `EncabezadoOperativo`; no arme encabezados a mano. |
| Un estado se partía en dos líneas. | ME-REG-DESIGN-02. Mida que ocupa una línea; no basta con que la página no desborde. |
| El aviso tapaba botones en el celular o seguía sobre otra pantalla. | Sale encima de la barra inferior y se retira al cambiar de pantalla o de cuenta. |
| El rechazo se perdía cuando se cerraba el formulario. | El mensaje se puede leer fuera del formulario, igual que la confirmación. |
| Una clase no llegaba a producción. | Escríbala completa y revise la compilación servida. |
| Al ampliar el texto, la tabla se salía. | Pruebe texto al 200 %, nombres largos e importes altos. |
| Una cifra mostraba 0 mientras cargaba o fallaba. | Muestre «—» o el motivo. |
| Un botón pasaba a ser otro y el clic enviaba el formulario. | Cada acción tiene su propio elemento. |

Antes de entregar, mire la pantalla servida en 390 y 1366 px y en los tres temas. Que no desborde es una medida técnica; que se vea bien lo decide el propietario.

## Identidad y tokens

- Logotipo: `apps/web/public/master-express.png`, sobre placa marfil. Lema: «Cada ceremonia, organizada de principio a fin.».
- Claro: fondo `#FBFAF7`, tinta `#16181D`, dorado `#B48338` en marca y acción principal, `#8C602A` en texto interactivo. Oscuro: fondo `#121417` y tarjeta `#1B1E23`.
- Inter, servida como un WOFF2 propio con `font-display: optional` y respaldo Arial. Pesos 400, 500, 600 y 700. Cifras con `tabular-nums`. [Licencia](../../apps/web/public/fuentes/inter-OFL.txt).
- Use tokens, no colores directos:

| Uso | Tokens |
| --- | --- |
| Página, tarjetas y portales | `background`, `foreground`, `card`, `popover` y sus `-foreground` |
| Texto de apoyo | `muted`, `muted-foreground` |
| Acción, enlace y selección | `primary`, `interactivo`, `primary-suave`, `secondary`, `accent` |
| Bordes, campos y foco | `border`, `input`, `ring` |
| Estados | `exito`, `aviso`, `error`, `info`, sus `-suave` y `destructive` |
| Marca y navegación | `marca-placa` y la familia `sidebar-*` |

### Tema

`ProveedorTema` cubre toda la app y `SelectorTema` ofrece Claro, Oscuro y Sistema. La preferencia vive en `theme` del navegador. El script de `index.html` aplica el tema antes de React; si el servidor envía una política CSP, autorícelo por hash. Los tokens están en `html` para que menús y diálogos los hereden.

## Composiciones vigentes por zona

Conserve estas composiciones al tocar la pantalla. El detalle de cada fase está en el [historial](../historial/README.md).

### Acceso y registro público

- Ingreso, recuperación, restablecimiento y selección de panel comparten un marco: dos zonas con separación curva desde 1024 px y una columna de hasta 576 px por debajo. «Mantener sesión iniciada» comienza sin marcar.
- `/registro/graduando` y `/registro/institucion` validan por paso, conservan los valores al retroceder y permiten editar desde la revisión. El resumen oculta la contraseña y parte del documento. Documento y NIT son texto. La aprobación institucional la hace un administrador y la contraseña se define en `/activar-institucion`.

### Administrador

| Vista | Composición |
| --- | --- |
| Panel principal | Indicadores que abren su detalle y `PendientesAtencion` con destino filtrado. |
| Eventos | Tarjetas con institución, fecha, lugar y estado. El detalle muestra una ceremonia a la vez, con selector a la derecha o lista compacta en teléfono. El regreso reabre el mismo evento. |
| Cuentas internas | Totales, filtros y una tarjeta por cuenta con tres iconos. «Administrar acceso» reúne rol, estado, sesiones, contraseña temporal y recuperación. La credencial se muestra una vez con Mostrar, Copiar y Finalizar. |
| Instituciones y solicitudes | Institución, representante y decisión por separado. El rechazo exige motivo. |
| Asignaciones y vinculación | Selectores de institución, evento y ceremonia opcionales; al cambiar uno superior se limpia el inferior. La confirmación nombra a las personas. |
| Paquetes y Papelera | Nombre, estado y precio en la cabecera; componentes en el cuerpo. Restaurar deja el paquete inactivo. |
| Gastos y resumen | Resultado de caja destacado; ingresos, cartera, gastos y operación debajo. La caja negativa lleva signo y explicación. |
| Reportes y Excel | Comparten selector, filtros, resultados y descarga. |

### Vendedor y Finanzas

- Vendedor: cuatro cifras de dinero, tres de actividad y lo pendiente. «Vender» son cuatro pasos para una o varias personas. Ventas y Recibos son módulos aparte. Lo guardado en el equipo está en «Sin enviar». Véase [ME-VENDEDOR](../product/ME-VENDEDOR.md#operación-vigente-desde-el-31-de-diciembre-de-2026).
- Finanzas: pendientes por urgencia y lo de hoy. Recaudos en cuatro pestañas, con confirmación de varios a la vez. La ficha separa el recaudo de su venta y muestra cuatro cifras; Vendedor muestra seis. Confirmar es un solo diálogo; con resultado incierto, la acción principal es «Consultar estado». Véanse las [referencias](../product/ME-FINANZAS.md#referencias-de-diseño).
- En teléfono, los filtros muestran el primero y guardan los demás en «Más filtros» (`PlegarFiltros`), con la cantidad aplicada.

### Portales y Mi perfil

- Graduando: referencia visual en [graduando-f0](../product/graduando-f0.html); el menú y los nombres son los de [arriba](#el-menú-de-cada-rol), no los del boceto. La autorización de datos ocupa todo el ancho y alto útil, y la bienvenida espera a que termine. Inicio dice lo que sigue: pedido sin pagar, pago en verificación, dato que falta o saldo. Inicio cambia con el momento: sin unir, en revisión, por venir, hoy, realizada y cancelada. Una ceremonia va primero y las demás debajo. Un cambio de fecha, hora o lugar se ve arriba, con lo de antes y lo de ahora, hasta tocar «Entendido».
- Pagar son tres pasos en la misma pantalla: valor, datos para pagar y aviso. Al enviar se dice que el saldo no baja hasta que Finanzas lo confirme.
- «Pagos por verificar» y «Graduandos por unir» ponen lo que escribió la persona junto a lo registrado, y la diferencia se dice con palabras, no solo con color.
- La Institución ve la programación de su sede.
- Mi perfil: identidad arriba y dos pestañas. La contraseña y el correo se cambian con códigos, sin escribir la contraseña actual.

## Pendiente de aprobación o evaluación

- El propietario no ha dado la aprobación estética de las composiciones de Vendedor ni de [las de Finanzas](../product/finanzas-05.html) (bienvenida, ayuda, tres pestañas de recaudos, folio, conciliación).
- Falta la evaluación integral de WCAG 2.2 AA.
- Los datos mínimos del registro de graduandos e instituciones y la baja de graduandos esperan respuesta en [ME-PREGUNTAS-ERNESTO](../product/ME-PREGUNTAS-ERNESTO.md).
