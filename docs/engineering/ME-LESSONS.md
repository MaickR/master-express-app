# Aprendizajes permanentes

Estos aprendizajes quedan como reglas. Dónde vive cada identificador está en [STANDARDS](STANDARDS.md#dónde-vive-cada-regla). Aquí se conserva la causa, sin repetir la matriz de cada fase.

| Aprendizaje | Regla |
| --- | --- |
| Una pantalla de acceso no acredita un ingreso. Hay que comprobar cookie, CSRF, sesión, rol, vigencia y flag del módulo. | ME-REG-ENV-01 y el contrato de autenticación |
| No se atribuye un fallo al frontend sin la respuesta del servidor. | ME-REG-QA-01 |
| Se reutiliza Fortify, Sanctum, hash, cambio inicial y revocación. V1 no agrega MFA. | ME-REG-REUSE-01 |
| Solicitud, encolado, aceptación, entrega y consumación de un correo son estados distintos. No se reenvía un desafío vencido ni se exponen OTP, tokens o contraseñas. | ME-REG-QA-01 |
| Ninguna pantalla se programa sin propósito y composición. Mobile first, tres temas, contraste de controles reales, 44 px, Radix, shadcn, Sonner y Lucide. | ME-REG-DESIGN-01 y ME-REG-PLAN-01 |
| Persona, cuenta, inscripción, ceremonia, institución, vendedor y venta no se mezclan. Los totales salen de la relación autoritativa. El precio histórico no se reescribe. | ME-REG-INTEGRIDAD-01 y ME-REG-FINANCE-01 |
| Mocks, backend, integración real, proveedor externo y aceptación humana se dictaminan por separado. | ME-REG-QA-01 y ME-REG-CLOSE-01 |
| Worktree, SHA, puertos, esquema y migraciones aplicadas se verifican juntos. Un HTTP 200 no acredita toda la operación. | ME-REG-ENV-01 |
| La respuesta de salud y la vigencia de la sesión son señales distintas. Las navegaciones con filtros deben caer en la pantalla pública al abrir en frío sin red. Las pruebas usan una compilación que registre el Service Worker. | ME-REG-OFFLINE-01 y ME-REG-QA-01 |
| Una descarga parcial puede desplazar una copia útil y aparentar una actualización válida. Se valida la cardinalidad del ámbito y se reemplaza la copia completa solo tras confirmar la transacción local. | ME-REG-INTEGRIDAD-01 y ME-REG-OFFLINE-01 |
| No se borran datadirs MySQL, respaldos, EFS, DPAPI ni worktrees. La evidencia cabe en un presupuesto corto y prefiere `E:\Codex-QA` cuando la raíz de aceptación está protegida. | ME-REG-STORAGE-01 |
| Un correo interno no se trata como buzón inexistente por el dominio, el rol o la ausencia de verificación. La salida del OTP exige una clasificación administrativa explícita. | ME-REG-PERSONA-01 |
| Autorizar una ceremonia no copia la lista en la cuenta ni convierte una asignación individual en acceso a toda la ceremonia. El alta operativa no es cuenta de portal ni fusión por nombre. | ME-REG-INTEGRIDAD-01 |
| Sumar el total de una venta después de unirla con sus líneas o sus recibos multiplica el dinero. El total vive en la venta y los abonos se agregan por venta. | ME-REG-FINANCE-01 |
| Una venta y el abono inicial comparten la confirmación de la persona y conservan UUID independientes. Guarde ambos antes de enviar y recupere el resultado de la venta antes de procesar el abono. | ME-REG-INTEGRIDAD-01 y ME-REG-OFFLINE-01 |
| La pantalla de acceso puede abrirse mientras el cierre sigue limpiando la copia anterior. La nueva sesión debe esperar ese cierre para preservar el aislamiento y aceptar el primer intento de ingreso. | ME-REG-PERSONA-01 y ME-REG-OFFLINE-01 |
| Un cliente anterior rechaza un rol nuevo dentro del arreglo de sesión. El servidor omite ese código si el cliente no anuncia el contrato, y el anuncio no autoriza el rol. | ME-REG-PERSONA-01. `TallerFundacionTest` compara `/api/mi-sesion` con y sin `X-ME-Contrato: taller`. |
| Una denegación autoritativa retira los datos que la interfaz había conservado. Un fallo de red puede mostrar la consulta anterior como desactualizada. | ME-REG-PERSONA-01. `datosAutorizados` oculta 401, 403, 404 y 419. |
| Una restricción de unicidad no acredita una carrera. La carrera se ejecuta con procesos independientes y el informe debe mostrar la acción que cada proceso ejecutó. | ME-REG-INTEGRIDAD-01. `ConcesionTallerConcurrenciaTest` rechaza una revocación sin identificador en vez de conceder. |
| Negar un permiso no sustituye el recorrido del rol que sí lo tiene. | ME-REG-QA-01. |
| Compilar no acredita el bundle abierto en el navegador. Hay que cotejar el HTML y el archivo ejecutado. | ME-REG-QA-VERSION-01. |
| La clave que decide si dos inscripciones se distinguen debe ser la misma en la búsqueda, el listado y el detalle, sin depender de la collation. | ME-REG-INTEGRIDAD-01. `TallerFundacionTest` de homónimos. |
| Un botón de ayuda de 44 px junto a un título flexible aumenta el encabezado o deja el icono en otra fila. | ME-REG-DESIGN-01. El icono visible acompaña la última palabra y la superficie de 44 px no entra en el alto de la línea. |
| Concatenar dos respuestas HTTP y aceptar una coincidencia no acredita cada carrera. | ME-REG-INTEGRIDAD-01. `ConcesionTallerConcurrenciaTest` lee el código de cada proceso y no convierte una excepción de revocar en una concesión. |
| Una unidad de producción no puede estar en dos estados ni nacer de una inscripción. La intención y la revisión viven dentro de la misma transacción. | ME-REG-INTEGRIDAD-01. `TallerProduccionTest` y `TallerProduccionConcurrenciaTest`. |
| Una ruta de Laravel no acredita el recorrido de la persona. La prueba de una relación operativa no se sustituye con un insert SQL. | ME-REG-QA-01. `TallerProduccionTest` vincula la capacidad compartida por HTTP. |
| Una intención nueva corresponde a una operación nueva. Si el resultado es incierto, se repite exactamente la solicitud anterior. Una cantidad no se reescribe al validarla. | ME-REG-INTEGRIDAD-01. `prepararEnvio` y `cantidadEntera` en el cliente de Taller. |
| La producción se prueba en colectivo, en individual y en mixto. Un ámbito no se ofrece si no tiene unidades elegibles. | ME-REG-QA-01. `Avance` elige el ámbito que sí tiene saldo y `TallerProduccionTest` cierra tres prendas individuales. |
| Corregir un dato no borra los que no viajaron en la solicitud. Un campo ausente se conserva; solo se quita si la persona lo envía vacío y la regla lo permite. | ME-REG-INTEGRIDAD-01. `actualizarNecesidad` usa la presencia de la clave. La variante se elige por `articulo_id`. |
| Un HTTP 404 no prueba que la escritura no ocurrió. También responde así un ámbito cuya autorización se retiró. | ME-REG-PERSONA-01. `cerrarEnvio` deja la intención abierta y la pantalla no muestra el detalle revocado. |
| La recuperación sigue disponible aunque el formulario desaparezca al cambiar los saldos. | ME-REG-INTEGRIDAD-01. La intención incierta vive en la coordinación de la pantalla, no en una cola nueva. |
| Una prueba de API no sustituye el recorrido de la persona por la interfaz. | ME-REG-QA-01. El cierre de Taller coteja pantalla, constancia y SQL. |

## Retrospectiva de ME-CLOSE-VEN

Las referencias indican el registro histórico o el código contrastado. La prueba de prevención indica qué repetir cuando una fase afecte el contrato.

| Área y problema observado | Causa e impacto | Solución vigente | Prevención, regla y prueba |
| --- | --- | --- | --- |
| Login. El cambio inicial repetía la temporal y terminaba en otro ingreso. [A05](../historial/ME-VEN-08.md#fase-a) | El primer ingreso y el formulario de cambio se trataban como verificaciones independientes. El operador repetía la credencial y perdía continuidad. | Prueba de un solo uso con vigencia de diez minutos y renovación de la sesión actual. Recuperación pública y restablecimiento administrativo revocan las sesiones. | ME-REG-UX-01. Ejecutar ingreso, cambio vigente, prueba vencida y revocación en navegador y con `SesionTest`. |
| Graduando. Las interrupciones del servicio y el estado del correo requieren resultados distinguibles. [ME-REG1B](../historial/ME-REG1B.md) | Una respuesta de la API o del proveedor solo acredita su propio paso. El titular puede quedarse sin una acción clara ante una interrupción o un enlace vencido. | Flujos y estados diferenciados para solicitud, acceso, recuperación y entrega. El recorrido de portal conserva el contexto frente a indisponibilidad recuperable. | ME-REG-ENV-01 y ME-REG-QA-01. Contrastar HTTP, sesión y persistencia. Para correo, correlacionar el trabajo y el proveedor y obtener confirmación del titular cuando se acredite recepción. |
| Institución. La aprobación y la entrega del enlace se podían interpretar como una sola confirmación. [ME-REG2A](../historial/ME-REG2A.md) | La decisión, el correo, la activación y el vínculo tienen causas y responsables distintos. Un error de correo puede dejar la cuenta aprobada sin acceso aún. | Aprobación y activación separadas. El portal consulta con vínculo activo a institución y sede, y se revoca al retirarlo. | ME-REG-PERSONA-01 y ME-REG-CROSSROLE-01. Probar la misma cuenta, activación, consulta de sede propia, denegación de sede ajena y revocación. Usar `ProgramacionInstitucionalTest` y navegador. |
| Administrador maestro. Un dato de gastos de pruebas alteró la revisión visual. [ME-ADMIN-FINAL](../historial/ME-ADMIN-FINAL.md) | Una base compartida por pruebas y aceptación mezcló estados. El titular dejó de tener un escenario estable para cotejar la vista. | Separación física de aceptación y automatización y datos representativos conservados para el recorrido. | ME-REG-QA-01 y ME-REG-QA-HANDOFF-01. Verificar puerto, esquema y datadir antes de fixtures y reservar cuentas y movimientos conocidos para el titular. |
| Vendedor. Selección y registro dentro del carrito podían perder contexto o devolver 422. [C05–C08](../historial/ME-VEN-08.md#fase-c) | Los flujos cruzaban pantallas y un filtro vacío llegaba como parámetro inválido. Se interrumpía la atención en el punto de venta. | Búsqueda y alta en contexto, filtros válidos y retorno con inscripción y líneas. Los permisos se revalidan en Laravel. | ME-REG-PLAN-01, ME-REG-UX-01 y ME-REG-CROSSROLE-01. Probar el recorrido con dos líneas, sin ceremonia filtrada, con alta válida y con ámbito ajeno. |
| Integración financiera. Un cálculo de demostración concatenó cadenas y los joins de varias líneas podían multiplicar importes. [ME-FIN-CORE-A](../historial/ME-FIN-CORE-A.md) y [C23–C24](../historial/ME-VEN-08.md#fase-c) | Operaciones sobre valores formateados o sobre filas repetidas generan cifras erróneas y decisiones incorrectas de recaudo. | Aritmética entera, total histórico en la venta y agregación de abonos por venta antes de unir relaciones. | ME-REG-FINANCE-01. Cotejar una venta con dos líneas y dos abonos en interfaz, API, SQL y Excel. Probar además el límite y las confirmaciones bajo concurrencia. |
| PWA. Una respuesta perdida o un cambio de cuenta inmediato podía dejar trabajo sin recuperar. [C18–C19 y C32](../historial/ME-VEN-08.md#fase-c) | Preparar el abono después de la primera respuesta perdía el vínculo. Abrir la siguiente sesión durante la limpieza interfería con la cuenta nueva. | Se guardan las intenciones dependientes antes de enviar. El ingreso espera el cierre, revalida la sesión y conserva las particiones del almacenamiento local. | ME-REG-CONTRACT-01 y ME-REG-OFFLINE-01. Simular la pérdida de una respuesta ya persistida, dos cuentas en el mismo perfil, revocación, copia vencida y actualización del Worker. |
| QA y almacenamiento. Tres pruebas fallaron al cambiar el puerto aislado. El cierre de Administrador también registró pérdida de una carpeta común a instancias de aceptación y pruebas, con causa y actor sin determinar. [ME-CLOSE-VEN](../historial/ME-CLOSE-VEN.md#concurrencia-focalizada) y [ME-ADMIN-FINAL](../historial/ME-ADMIN-FINAL.md) | La suposición de puerto fijo impedía ejecutar el contrato. Una raíz compartida aumenta el impacto de operaciones de almacenamiento. | Puerto explícito y validación efectiva desde cada proceso en las pruebas afectadas. Datadirs de aceptación y automatización separados y preservados. | ME-REG-ENV-01 y ME-REG-STORAGE-01. Ejecutar con otro puerto permitido, rechazar a propósito un datadir distinto y verificar las raíces físicas antes de una tarea de limpieza autorizada. |

## Hallazgos de planificación ME-FIN-F0

- Aceptar un parámetro en validación no acredita que el filtro se aplique. En `ComercialController::index` la búsqueda de persona pertenece a `propias`. Revisar la rama de consulta de cada rol y probar dos filas que el filtro deba separar.
- El resumen por fecha de venta, el recibo por registro y el recaudo por confirmación responden preguntas distintas. Un abono de ayer confirmado hoy sirve para probar el enlace correcto de cada cifra. La fecha civil del gasto también se distingue de la de pago.
- Al salir un gasto de pendientes pudo haber pago o anulación. Un error de transporte no es un rechazo, y repetir un POST con el mismo UUID puede ejecutar la operación si no había llegado. Separar lectura, reintento autorizado y evidencia de persistencia.
- La inspección de F0 identificó diferencias de autorización entre consultas y de protección entre rutas de escritura. Son hipótesis de riesgo a verificar en [FN03 y FN25](../product/ME-FINANZAS.md#matriz-de-aceptación), sin atribuir incidentes ni pruebas funcionales a esta fase.

## ME-FIN-F1 · Autorización y consulta exacta

- FN03 reprodujo dos lecturas indebidas en el escenario aislado. Una asignación residual puede satisfacer el filtro de ámbito. Comprobar rol y habilitación en la consulta de origen antes de restringir filas. Probar el modo implícito, `propias=0` y `propias=1` después de la rotación.
- Una serie y una referencia localizan el movimiento para la persona. Al abrirlo, verificar la pareja venta y abono en servidor y comprobar la correspondencia de la respuesta en el cliente antes de presentar acciones. Incluir el recibo 26 en una venta con varias páginas.
- El panel separa tres relojes. Aplicar la fecha local a cada hecho económico y dirigir el indicador de recaudo al corte por confirmación. La bandeja por registro puede contener otra población.
- La prueba de 1.024 px con texto al 200 % detectó controles comprimidos. Comprobar el espacio real dentro del marco y las áreas interactivas. La ausencia de scroll horizontal por sí sola no acredita legibilidad.

### Recaudo y sesión en ME-FIN-F2

- Un cierre de diálogo o una respuesta perdida pueden ocurrir después de enviar la solicitud. El bloqueo inmediato, el recibo exacto y la identidad de sesión son controles distintos. El importe y autoría se verifican al consultar.
- Hold de QA antes del envío y corte después de que responde Laravel son pruebas distintas. El segundo se acredita con una escritura MySQL y un único registro de auditoría. Con HTML aún disponible se puede comprobar la caída exclusiva del API.
- Al ampliar texto, los botones del diálogo deben poder envolver su etiqueta y conservar las dimensiones táctiles. Medir después de que termine la animación y comprobar el foco con teclado.

### Gastos, corte e informes en ME-FIN-F3

| Hallazgo | Causa y prevención |
| --- | --- |
| Un POST de pago sin token CSRF del mismo origen se aceptaba | Laravel admite el mismo origen sin token y la lista forzada no incluía el pago. Enumerar cada escritura de dinero y probar 419 con la comprobación real de CSRF. Regla CSRF de STANDARDS y F3-32 |
| «Revisar gasto» abría el diálogo y perdía el foco | React reutilizó el botón y lo convirtió en envío durante el mismo clic. Usar elementos distintos por acción y probar la reapertura con teclado. DESIGN de Finanzas |
| Constancia tardía en un contexto ya ajeno | Mostrar la respuesta sin revalidar la sesión. Verificar la identidad antes de presentar el resultado. F3-31 y F3-72 |
| Un gasto ya no figura entre pendientes | Puede haberse pagado o anulado. Solo la misma intención recupera la constancia propia y, sin ella, se coteja con Administración. ME-REG-BANDEJA-01 |
| La fecha civil del gasto, la fecha efectiva del pago y el instante de confirmación responden preguntas distintas | El corte histórico cambia con un pago retroactivo y no es un acta. Probar el día anterior, el siguiente y el tramo. F3-37 a F3-40 |
| La vista previa no garantiza el archivo | Reconsultar al exportar y aceptar el 422 tardío. ME-REG-EXPORT-01 |
| La base de pruebas y los conteos globales se contaminan con escrituras multiproceso | Separar base transaccional limpia, base de integración y concurrencia, y base de revisión. Hacer repetibles los guiones con datos propios. ME-QA-PROTOCOL |
| En Windows PowerShell 5 `Add-Content` escribe en ANSI | Editar documentos con herramientas que conserven UTF-8 y comprobar caracteres de reemplazo antes del commit |
| «Recuperar constancia» parecía una lectura y repetía el POST | El nombre de la acción debe decir que vuelve a enviar. Puede completar el pago o devolver la misma constancia, sin crear otro. F4-H1 |
| `npm run lint` fallaba en bundles de qa.local | Ignorar solo esos artefactos. El código versionado sigue dentro del lint. F4-H2 |
| Las reglas de F0 a F4 no evitaron la auditoría del propietario | Se citaban al cerrar y no tenían una comprobación de lo que la persona lee: folio, etiqueta COP, ayuda y bienvenida. ME-REG-OWNER-01 exige evidencia por regla. `tests/moneda-visible.mjs` cubre las etiquetas |
| Un UUID abreviado parecía una referencia de venta | No es único ni explicable. El folio `V-` y seis dígitos es interno y no sustituye el UUID ni el recibo. ME-REG-REFERENCE-01 |
| SheetJS 0.18 escribe anchos, autofiltro y formato numérico, y no congela filas ni ajusta texto | No afirmar en la interfaz una presentación que el archivo no contiene. ME-REG-EXPORT-02 |
| `LPAD(folio, 6)` devolvía el mismo texto para 1000000 y 1000001 | MySQL recorta cuando el valor supera la longitud. El mínimo de seis dígitos se expresa con `GREATEST` y no se trunca. ME-FIN-05E |
| La carrera de folios dejó ventas y un administrador en la base transaccional | Esa prueba confirma datos y corresponde a 3366. 3369 asume conteos globales vacíos |
| `eventos` no tiene columna de nombre | El selector muestra fecha, lugar e institución. No se inventa un nombre de evento. ME-FIN-FINAL |
| Consultar una constancia después de reiniciar no es repetir el POST | La lectura usa `confirmado_por` de la sesión. Un gasto ajeno responde vacío. ME-FIN-FINAL |
| El código nuevo estaba en Git y el propietario vio la interfaz del 14 de diciembre | `index-Din3zPiE.js` seguía respondiendo 200 y la pestaña abierta no volvía a pedir el HTML. Hay que retirar los assets ajenos y recargar el documento sin borrar IndexedDB. ME-REG-QA-VERSION-01 |
| «Por verificar» se partía en la columna Estado al 10 % | El indicador corto va en una línea y la columna cede el ancho. Si no cabe, se usa la tarjeta. ME-REG-DESIGN-02 |
| Recargar el documento al detectar otra compilación puede cortar un pago a medias | La página espera a que no haya diálogo ni campos modificados. El Service Worker avisa y no navega por su cuenta |

### Inventario de Taller en ME-TAL-F3

| Hallazgo | Causa y prevención |
| --- | --- |
| Después de «Comprobar resultado», la operación siguiente recibía 409 | El formulario reutilizaba la intención ya resuelta. Una intención registrada, comprobada o descartada no se vuelve a enviar con otro contenido. F30-01 |
| Una cantidad inválida desaparecía y se guardaba el resto | El formulario omitía el campo que no pasaba la validación. Un valor inválido detiene todo el envío y el error se muestra junto a su campo. F30-03 |
| El formulario quedaba bloqueado tras un error local | El estado «ocupado» se marcaba antes de validar. Solo una solicitud en curso marca el formulario como ocupado; la revalidación posterior no lo bloquea. F30-01 |
| Una pestaña abierta seguía con la compilación anterior | El vigilante dependía del Service Worker. Se compara la compilación servida por separado y se recarga una sola vez, cuando no hay una edición abierta. F30-05 |
| Registros válidos recibían 429 | Los grupos `throttle` sin prefijo comparten la clave de la cuenta. Cada grupo de Taller lleva su prefijo, y el inventario tiene su propio contador de lecturas, porque una pantalla de ceremonia consulta producción y prendas a la vez. F3.0 y F3D |
| Ante un 429 la consulta decía «Revisa la conexión» | Un límite de solicitudes no es un fallo de red. El aviso dice que hubo muchas consultas seguidas y cuánto esperar. F3D |
| Una recarga perdía la intención incierta y repetir una entrada la acreditaba dos veces | La identidad se guarda en el navegador antes de enviar, por cuenta y destino, y si no se puede guardar no se envía. La revisión y su 409 no protegen las operaciones que solo suman. F3I-03 |
| Una prueba repetida sobre la base de revisión cambia el caso numérico | Los guiones de recorrido son acumulativos. Para acreditar el caso completo hay que usar un artículo y una necesidad nuevos en cada ejecución. F3D |
| Un indicador mostraba 0 mientras la consulta cargaba, fallaba o venía por páginas | Un valor desconocido no es un cero confirmado. `Indicador` muestra «—» con «Sin dato todavía» para lectores de pantalla y la etiqueta dice cuándo la cifra cubre solo una página o las 50 últimas incidencias. |
| La necesidad confirmada podía bajar de lo ya apartado, entregado o prestado | La corrección solo miraba el trabajo de producción. Toda operación que reduce una cantidad debe contrastarla con los compromisos físicos de la otra mitad del sistema, dentro de la misma transacción y con la prueba que la reproduce. |
| Una prenda personalizada podía apartarse en una ubicación donde solo había prendas de otro trabajo | La cuota propia se calculaba sobre el total del trabajo. Se calcula por ubicación con los movimientos `entrada_produccion` y los apartados de esa ubicación. Un inventario por conteo no sigue piezas individuales: la atribución tras daños queda como decisión pendiente. |
| El guion de QA no abría Chrome con rutas de perfil relativas | Chrome ignora un `--user-data-dir` relativo y se cierra con el código 13. La ruta del perfil se resuelve siempre como absoluta. |
| Sin red, la consulta quedaba en «Consultando…» | TanStack Query pausa la consulta sin red en lugar de fallar. El aviso de la pantalla lee el estado de conexión además del error de la consulta. |
| El campo de fecha perdía el contorno de foco al pasar al selector de calendario | El control nativo recibe el foco dentro del campo y `:focus` deja de coincidir. Los campos de fecha usan `focus-within`. |
| Una respuesta 200 cortada se trataba como rechazo y borraba la intención | Todo fallo que no venga del cliente de sesión deja el resultado incierto. Un 429 en un reintento tampoco prueba que el primer envío no se guardó. |
| La prenda personalizada se seguía ofreciendo después de un daño sin saber de qué trabajo era | Si el inventario cuenta por artículo y ubicación, una baja se descuenta de lo asegurable de cada trabajo hasta que se decida cómo identificar las piezas. |
| Resolver una operación desde el aviso global la hacía desaparecer sin constancia | Toda vía de recuperación termina mostrando qué se registró. |
| El guion de QA fallaba con datos acumulados o al escribir antes del refresco | Buscar en todas las páginas y esperar la revisión nueva antes de la siguiente escritura. |

### Correcciones de Taller en ME-TAL-UX-02

| Hallazgo | Causa y prevención |
| --- | --- |
| La constancia desaparecía o quedaba fija sobre otra pantalla | Vivía dentro del formulario que la producía. La confirmación se anuncia desde la capa de escritura, una vez por intención, y se retira al cambiar de destino o de cuenta. |
| La pantalla ofrecía unidades que la escritura rechazaba | La consulta y el comando calculaban la disponibilidad por separado. Ambos usan la misma función, y la prueba compara lo mostrado con lo admitido. |
| Sin red, el envío esperaba y salía solo al volver | TanStack Query pausa las mutaciones por defecto. Las escrituras que no admiten cola usan `networkMode: 'always'` y comprueban la conexión antes de guardar la intención. |
| Una clase de Tailwind no llegaba al CSS de producción | Se armaba en tiempo de ejecución y solo existía porque otro módulo la escribía completa. Escribir cada clase literal y verificar la compilación servida. |
| El estado elegido era correcto para el lector y no se veía | `aria-pressed` y `aria-current` no traen estilo. El estilo de opción se asocia a esos atributos y se comparte. |

## Integración entre roles en ME-TAL-F4A

- Cancelar en un módulo obliga a revisar cada escritura y cada contador de los módulos que leen esa entidad, no solo el que primero se probó. F3 bloqueaba el despacho y producción seguía escribiendo.
- Toda captura manual que una persona pueda equivocar necesita su camino de corrección en la misma fase.
- Un mensaje de error dentro de un formulario se pierde si la actualización retira el formulario. El rechazo debe poder leerse fuera, como la confirmación.
