# Finanzas · Especificación de V1

**Vigente desde el 31 de diciembre de 2026.** Ver [Operación vigente](#operación-vigente). Prevalece sobre el resto donde difieran.

**ME-FIN-F4 · 14 de diciembre de 2026.** Auditoría integral y cierre técnico en [Entrega de ME-FIN-F4](#entrega-de-me-fin-f4) y [ME-CLOSE-FIN](../historial/ME-CLOSE-FIN.md).

**ME-FIN-F3 · 14 de diciembre de 2026.** Gastos, pago seguro, conciliación, cartera e informes en [Entrega de ME-FIN-F3](#entrega-de-me-fin-f3).

**ME-FIN-F2 · 14 de diciembre de 2026.** El recorrido de confirmación y recuperación está en [Entrega de ME-FIN-F2](#entrega-de-me-fin-f2).

**ME-FIN-F1 · 14 de diciembre de 2026 · Alcance y diseño F0 aprobados para construir F1.** Ver [implementación, evidencias y límites de F1](#entrega-de-me-fin-f1). La autorización de construcción no acredita aceptación humana del producto ni habilita F2.

**Antecedente ME-FIN-F0 · 13 de diciembre de 2026.** Base `041a9826f9f70ae74c4353b0beeff75ba9aeb87a` de `develop`, squash del PR #31. Esta revisión actualiza el diagnóstico de ME-CLOSE-VEN. El diagnóstico, las propuestas y las evidencias F0 se conservan con su fecha y base. Los resultados de F1 prevalecen para el código actual.

[Referencias adaptables](finanzas-f0.html) · [Muestra de escritorio](finanzas-panel.png) · [Muestra móvil](finanzas-recibo.png) · [Matriz de permisos](ME-PERMISOS.md#control-financiero-por-acción) · [Preguntas](ME-PREGUNTAS-ERNESTO.md) · [Matriz de aceptación](#matriz-de-aceptación)

## Operación vigente

- **Inicio.** Pendientes por urgencia, cinco por página. Urgente: pagos avisados y recibos con más de un día. Importante: recibos recientes y gastos por pagar. Por revisar: recibos que corrige el vendedor, saldos y ceremonias canceladas.
- **Pagos por verificar.** Lo que se busca en el banco y la respuesta van juntos en escritorio y seguidos en teléfono. Un toque copia el valor avisado, hay WhatsApp con mensaje escrito y se pasa al siguiente pago sin volver a la lista.
- **Recaudos.** Por confirmar, Por corregir, Confirmados y Todos. Arriba, lo que recibió cada vendedor por forma de pago. Se marcan hasta 50 recibos y se confirman juntos; cada uno conserva su constancia y repetir el envío no confirma dos veces. Los que no se pueden confirmar se listan con su motivo. «No coincide» devuelve el recibo al vendedor.
- **Ventas y cartera.** Diez por página, con búsqueda por graduando y por vendedor.
- **Gastos.** Muestra para qué es, quién lo registró y el detalle. La forma de pago se elige de la misma lista que usa el vendedor.
- **Cuentas** reemplaza a Conciliación. Entró, Salió y Quedó, y cuatro cajas: dinero que entró, dinero que salió, lo que nos deben y lo que se vendió. Las líneas con flecha abren los movimientos que las forman, con las mismas fechas. La dirección sigue siendo `vista=conciliacion`.
- **Reglas que no cambian.** Quien registró un recibo no lo confirma. Una venta anulada no suma en ninguna cifra.

| Método y ruta bajo `/api/comercial` | Uso |
| --- | --- |
| `GET recaudos/por-vendedor` | Lo pendiente por vendedor y forma de pago |
| `POST recaudos/confirmacion` | Confirmar de 1 a 50 recibos |
| `POST ventas/{venta}/abonos/{abono}/novedad` | Avisar que no coincide |

## Para el usuario

Finanzas comprueba que cada recibo corresponda al dinero recibido, registra el pago efectivo de gastos ya creados por Administración y explica las diferencias entre lo vendido, lo pendiente y la caja del período. Trabaja con el movimiento original. Vendedor registra la venta y sus abonos. Administración conserva la gestión de cuentas, programación, catálogo y gastos. El graduando operativo se distingue de la cuenta del portal. Institución y Graduando conservan sus accesos vigentes.

### Jornada y recorrido mínimo

Hipótesis de frecuencia y urgencia para contrastar en la revisión. No se han observado turnos reales ni medido sus tiempos. Cada fila identifica el trabajo, lo que ya se sabe y la única entrada necesaria. Las letras remiten a las vistas de abajo.

| Momento y prioridad de atención | Camino desde el panel | Datos conocidos y decisión humana | Resultado o alternativa |
| --- | --- | --- | --- |
| Antes, cada inicio de jornada | Ingresar, elegir Finanzas solo si hay varios paneles, leer P01 | Sesión trae nombre y rol. El servidor trae hora, ámbito, pendientes de días anteriores y actividad de hoy | Verificar disponibilidad antes de actuar. Si falta un servicio, atender los demás bloques válidos |
| Antes, por ceremonia | R01 muestra la ceremonia de los recibos. C01 acota institución, evento o ceremonia | Usar la programación que acompaña movimientos autorizados. Si aún no hay movimientos, coordinar la agenda con Administración | No inferir que se canceló la ceremonia ni solicitar acceso al calendario administrativo |
| Durante, repetida y urgente | Vendedor comunica serie y número. Abrir R01, buscar el número, cotejar serie, nombre y ceremonia, abrir R02 | El sistema trae venta, líneas históricas, importe, medio, autor y estado. El operador contrasta el recibo y la evidencia disponible | Si aún está local en el equipo del vendedor, pedir que complete el registro en línea. Evitar crear otro recibo |
| Durante, por cada coincidencia | R02 → Confirmar recaudo → R03 → confirmar una vez | No transcribir importe, fecha, actor ni referencia. Un abono parcial de la venta se confirma íntegro, igual que el abono que la completa | Ver estado y confirmador, actualizar saldo y volver a pendientes. Si llegó solo parte del recibo o hay duda, dejar pendiente y consultar al responsable |
| Durante o después, frecuente | V01 → Con saldo → V02 → recibo | Buscar autor por nombre o cuenta y acotar fecha de venta. Para buscar al graduando usar R01 cuando tenga recibo | Comparar paquetes, seis cifras y responsables. No distribuir un abono entre líneas ni exigir otra visita para verificarlo |
| Durante o después, según desembolso | G01 → Registrar pago → G02 → G03 | Administración ya informó concepto, categoría, fecha y valor. Ingresar solo fecha efectiva y, si existen, medio y referencia | Registrar pago total ya realizado. Si difiere el valor o cambió el gasto, detener ese pago y volver a cotejar |
| Después, cada corte | C01 → elegir fechas y, si aplica, ámbito → revisar movimientos, caja y cartera | Fechas de registro, confirmación y pago proceden del servidor. Comparar el soporte y la entrega del vendedor con esos momentos | Ante diferencia, identificar si es temporal, pendiente o de ámbito. Volver al recibo o gasto, sin cerrar, ajustar ni revertir el período |
| Después, consultas puntuales | R01 Confirmados o V01 → autor histórico → V02 | Distinguir homónimos por cuenta, verificar serie y número, fechas y responsables incluso después de rotación | La baja del vendedor no reasigna el movimiento. Un gasto pagado solo se ve agregado en el corte vigente |
| Después, según solicitud | V01 → I01 → Excel de ventas o C01 → Excel de corte o solo cartera | Revisar el período y el alcance real de cada archivo. Acotar si supera el máximo | Sin copiar cifras ni entregar automáticamente a terceros. Si cambió la consulta, regenerar |
| En cualquier momento, prioridad inmediata | E02–E06 → comprobar conexión, sesión y estado del registro | El sistema diferencia fallo de lectura de respuesta perdida. El operador reingresa si corresponde y coteja el movimiento antes de otro intento | Suspender la acción incierta. No repetir por intuición, incluso tras recarga |

### Prioridades y límites

| Prioridad | Entrega y motivo |
| --- | --- |
| P1 | Acceso, ámbito, perfil, autoría y continuidad de sesión para saber quién actúa. Panel y bandeja para encontrar el trabajo de hoy y el acumulado. Historial de ventas, cartera y recibos para explicar saldos y confirmar sin duplicar. Gastos pendientes y registro de pago total para acreditar egresos. Corte y Excel vigentes para cotejar caja y entregar cifras reproducibles. Recuperación y permisos negativos son condiciones de cada operación. |
| P2 | Búsqueda ampliada por institución, ceremonia, graduando o vendedor donde falte contrato, selectores por nombres en el corte, contexto adicional del gasto e historial individual de pagos solo con autorización de campos y alcance. Desgloses por medio y categoría ya calculados y otros informes básicos solo si resuelven una pregunta repetida. No impiden verificar un recibo, pagar ni exportar hoy. |
| P3 | Atajos a consultas frecuentes o planificación de próximas ceremonias si se comprueba volumen, utilidad y acceso. No guardar consultas privadas por defecto. |
| Fuera de esta propuesta | Facturación electrónica, contabilidad general, extractos e integración bancaria, transferencias, cierre irreversible, arqueos formales, taloneras oficiales, soportes adjuntos, pagos divididos, corrección, reversión, devoluciones, descuentos, comisiones y avisos automáticos. Requieren definición propia de proceso, responsabilidad, evidencia y autorización. No hay acciones de venta, creación, edición, eliminación ni anulación de gastos en Finanzas. |

Se mantienen provisionales el alcance comercial global por rol, la separación por cuenta y las reglas de soporte, entrega y corte de [11–18, 25–28 y siguientes](ME-PREGUNTAS-ERNESTO.md). La aprobación visual no resuelve esas preguntas. Al revisar, seguir la venta de control, un recibo discrepante y un pago interrumpido, elegir la composición de cada ID y dejar constancia de versión, decisión y excepciones.

### Destinos y composición

Se conserva `/comercial/finanzas` como ruta base B. Los parámetros siguientes son navegación **propuesta** sobre el mismo destino. Mantener el pathname permite volver desde Mi perfil con la validación actual. Inicio agrupa Panel Principal. Gestión financiera agrupa Recaudos, Ventas y cartera y Gastos. Control financiero contiene Conciliación. Informes queda dentro de la consulta que origina cada archivo. Una pantalla independiente repetiría filtros y resultados. Mi perfil y Cerrar sesión viven exclusivamente en el menú superior compartido. Con varias concesiones, conservar la elección de panel.

| ID y ruta relativa a B | Acceso y tarea principal | Controles, detalle, regreso y estado específico |
| --- | --- | --- |
| P01 · B | Finanzas, empezar por los recibos pendientes | Abrir R01, G01 o V01 con filtro visible. Actividad de hoy y acceso a C01. Sin paginación. Al volver refrescar conservando la posición. Vacío confirmado muestra «Al día» y las consultas disponibles |
| R01 · `?vista=recaudos&estado=por-verificar` | Finanzas, localizar un recibo. Alternar Por verificar y Confirmados | Nombre del graduando, serie o número en un campo, fecha de registro desde/hasta, página del servidor. Ver referencia completa, nombre, ceremonia, medio, fecha, importe y estado. R02 vuelve al resultado. «No hay recibos por verificar» se distingue de «Sin coincidencias» |
| R02 y R03 · R01 y selección en memoria | Finanzas, revisar el recibo exacto y confirmar si procede | Identidad operativa, ceremonia, venta, vendedor, paquetes históricos, importe del abono, serie, referencia, medio, registro y confirmación con cuenta y hora. Ver venta en contexto. Un solo diálogo con Cancelar y Confirmar recaudo. Si está confirmado mostrar autor y hora, sin acción. Si es propio indicar «Debe confirmar otra persona» |
| V01 · `?vista=ventas` | Finanzas, localizar venta o cartera. Filtro `atencion` y acceso a I01 | Todas, Con saldo, Con abonos por verificar o Pagadas. Vendedor, cuenta, fecha de venta, página. Fila con paquetes, autor, fecha, referencia breve, vendido, saldo y por verificar. Vacío filtrado ofrece limpiar. Abrir V02, al cerrar restaurar fila |
| V02 · V01 y venta seleccionada | Finanzas, explicar el saldo | Autor y estado actual de cuenta, referencia, fecha, líneas con componentes y precio, seis importes y recibos paginados aparte. Mostrar todos o solo pendientes. Abrir R02 en contexto, volver al mismo recibo. «Sin abonos registrados» mantiene el total de venta |
| G01 · `?vista=gastos` | Finanzas con Gastos y pagos disponibles, revisar pendientes y registrar pago | Página de pendientes, sin filtros ficticios. Concepto, categoría, fecha del gasto e importe. Detalle G02 en la selección y confirmación G03. Volver conserva página, si queda vacía retroceder a la última válida. «Sin gastos pendientes» requiere respuesta válida |
| G02 y G03 · G01 y selección | Misma concesión y responsable distinto para pagar | Fecha efectiva obligatoria, medio y referencia opcionales, revisión oculta. Mostrar importe fijo y revisar fecha, concepto y medio al confirmar. Cancelar el diálogo conserva campos. La respuesta acredita fecha, confirmador y resultado. Histórico agregado en C01 |
| C01 · `?vista=conciliacion` | Finanzas con Gastos y pagos disponibles, revisar corte | Desde, hasta y corte, institución, evento, ceremonia. Hoy al entrar desde P01, rango abierto al limpiar con corte hoy. Sin páginas. Mostrar solo cartera o corte completo, descargar lo visible. Sin movimientos del período puede existir cartera anterior. Atrás recupera origen |
| I01 · `?vista=ventas&informe=1` | Finanzas, verificar y descargar ventas por fechas de venta | Vista previa paginada, rango inicial tomado de V01, solo fechas. Advertir que incluye todos los autores y estados antes de descargar. I02 si supera 1.000. Volver restaura V01, incluso sus filtros adicionales |

**Navegación común.** Una entrada de historial por cambio de destino, detalle o diálogo. Atrás cierra primero la capa superior sin ejecutar ni repetir operaciones, después vuelve al origen. Al entrar directamente, cerrar lleva al listado base. Reemplazar el estado al filtrar, sin acumular pulsaciones. Conservar solo vista, fechas, estado y página en URL de navegación. Texto libre, cuentas, referencias, selecciones, desplazamiento y activador se asocian en memoria a sesión y entrada, sin datos privados en historial persistente. Tras recarga sin contexto privado, quitar filtros no recuperables, volver a página 1 y avisar. El cambio de identidad descarta todo. Al volver de Mi perfil validar sesión y ruta y recuperar contexto permitido.

**Listados.** Fechas civiles válidas y selectores aplican al cambiar. Texto espera 300 ms. Reiniciar página al filtrar, cancelar la consulta desplazada, conservar los demás campos y ofrecer Limpiar filtros cuando aplique. Por defecto R01 no recorta por fecha, para mantener pendientes antiguos. Páginas de 25, rango y total del servidor, Anterior, Página n de m y Siguiente solo cuando se pueda navegar. Mantener filtros independientes al cambiar pestaña. En detalle con varios recibos, jamás elegir por posición o solo por número físico. Eliminar la fila resuelta de pendientes al revalidar, anunciar el resultado y enfocar la siguiente o el título del listado.

### Panel Principal

P01 abre con «Hola, Ana» a partir del nombre humano disponible, o «Hola» sin inferirlo del correo. La cabecera identifica Finanzas, conexión, tema y cuenta. Mostrar ámbito comercial autorizado, fecha Bogotá y hora del último cálculo válido. No presuponer un turno. Primero trabajo acumulado a la hora de consulta, después actividad de hoy. No usar próximas ceremonias como tarea sin una fuente de programación financiera.

| Bloque | Unidad y fuente propuesta | Destino exacto |
| --- | --- | --- |
| Recibos por verificar | Cantidad de abonos sin confirmación e importe de esos abonos en todo el ámbito, incluso antiguos. Incluye propios que exigen otra persona | R01 `estado=por-verificar` sin fechas |
| Gastos por pagar | Cantidad y suma de gastos vigentes sin pago, mismo predicado de G01. Depende de Gastos | G01 sin recorte |
| Ventas con saldo | Cantidad de ventas con saldo positivo y saldo total actual del ámbito, todas las fechas | V01 `atencion=saldo-pendiente` sin fechas |
| Valor vendido hoy | COP por fecha de venta local | V01 `desde=hoy&hasta=hoy`, sin atención |
| Recaudo confirmado hoy | COP por instante de confirmación, incluso de abonos antiguos | C01 hoy, foco en ingresos. R01 filtra registro y daría otra población |
| Resultado de caja hoy | COP confirmados menos gastos efectivamente pagados hoy, con signo. Requiere corte disponible | C01 hoy, foco en caja y ambos componentes |

Mostrar importes de trabajo bajo su cantidad, sin sumar tarjetas entre sí. No equiparar cantidad de ventas con número de recibos ni saldo con máximo registrable. Los destinos de C01 son resúmenes, sin simular una lista por fecha de confirmación. Si falta Gastos, conservar ventas, saldo y recibos, omitir su tarea y el acceso al corte no habilitado. Mostrar ingreso de hoy como cifra informativa si la consulta independiente lo respalda. Una falla temporal conserva el espacio con aviso y reintento. No presentar cero sin respuesta.

## Informe técnico para el asesor

### Diagnóstico y reutilización en 041a982

**Implementado** indica código presente, **parcial** una capacidad con límites, **habilitado** exige configuración, esquema, sesión y concesión efectivos. Comercio y Gastos nacen apagados en `config/comercial.php` y `config/gastos.php`. F0 no comprueba flags ni esquema aplicado. **Probado** aquí se refiere solo a evidencia histórica identificada. **Propuesto** exige aprobación y construcción. **Pendiente** conserva la decisión abierta. Los textos de [BASELINE](../engineering/BASELINE.md) que sitúan Vendedor en su rama y la etapa inicial de [AUTENTICACION](../engineering/AUTENTICACION.md) son anteriores a esta integración. La pantalla actual sigue siendo Consulta comercial. El diagnóstico previo sobreestimaba los filtros visibles de atención y omitía el Excel de conciliación y cartera. Tampoco se debe deducir de IDENTIDAD que no existe gestión interna de roles. Hay controladores y rutas de cuentas administrativas.

Rutas relativas a `apps/web/src`. En la tabla, `F/` significa `features/` y `S/` significa `shared/`. Los cambios de la última columna son propuestas.

| Capacidad y archivo | Contrato, dependencia y límite vigente | Reutilización y cambio |
| --- | --- | --- |
| Acceso · `app/App.tsx`, `app/pages.config.ts`, `F/acceso/destinos.ts`, `F/acceso/ProveedorSesion.tsx` | Rol `finanzas` abre `ConsultaComercial` en B. Sesión compartida, selección multirrol, cambio inicial, renovación y revocación | Conservar la entrada y el proveedor. Delimitar la vista por parámetro validado, también en una cuenta Vendedor–Finanzas |
| API · `F/acceso/cliente-sesion.ts` | `solicitar` usa credenciales, AbortSignal, no-store y CSRF, `consultarSesion` valida identidad. No prueba por sí solo quién conserva el permiso al escribir | Reusar cliente, comprobar cuenta, respuesta y fallos por acción. No registrar cuerpos ni claves |
| Navegación · `S/components/PanelOperativo.jsx`, `F/ventas/panel-vendedor.jsx` | Grupos, activo, nombre, rol, avatar, retorno, Sheet y menú. La pantalla financiera actual tiene un enlace de perfil y cierre separados | Montar el panel compartido con rol visible Finanzas y navegación mediante B. No montar la sincronización de Vendedor |
| Cuenta · `F/personal/mi-perfil.tsx` y `PanelOperativo` | `/MiPerfil?panel=finanzas` valida rol y pathname de retorno. El menú también permite elegir panel según sesión | Reusar íntegros perfil, identificador sin buzón, cambio de contraseña y cierre. Probar ida y regreso |
| Cabecera · `S/components/composicion-operativa.tsx` | `EncabezadoOperativo` recibe título, descripción, nivel, icono, acciones y referencia. Incluye avatar, estados y acciones de icono compartidos | Nivel 1 por destino, nivel 2 por sección, foco en título tras navegar |
| Indicadores · `S/components/IndicadoresPanel.jsx`, `indicador-detallado.jsx`, `F/ventas/inicio-vendedor.jsx` | Etiqueta, valor, icono, tono y destino opcional. No suministran datos financieros | Usar enlaces de un solo foco para P01 y criterios explicados en C01. Ajustar rejilla a tres |
| Dinero · `S/components/campo-importe.jsx`, `F/finanzas/cliente-gastos.ts`, `F/ventas/importes-venta.jsx` | `CampoImporte` es de entrada, `formatoCOP` usa BigInt, `ImportesVenta` lee seis claves | Reutilizar la lectura. Ninguna confirmación permite introducir valor. Reservar el campo compartido para capturas autorizadas |
| Fechas · `S/ui/input.jsx`, `app/index.css`, `S/utils/fecha-colombiana.js` | Input date aplica `campo-fecha`, mínimo 46 px. ISO civil y presentación local | Reusar, validar rango antes de consultar y acotar fecha de pago y corte hasta hoy |
| Filtros · `S/hooks/usar-filtros-automaticos.js`, `F/ventas/ventas-vendedor.jsx` | `useFiltrosAutomaticos` captura formulario y valida rango. La vista del vendedor usa `propias`, copia y `cuenta_consulta` | Reusar hook, presentación y teclado, excluir adaptador local y botón Aplicar redundante. Solo filtros efectivos |
| Páginas · `S/components/paginador.tsx` | `pagina, ultima, total, desde, hasta, cambiar, ocupado, etiqueta`. La vista comercial no pasa todo el rango | Mapear `current_page,last_page,total,from,to`. Separar listado y recibos internos |
| Diálogos · `S/components/confirmacion-accion.jsx`, `S/ui/alert-dialog.jsx`, `dialog.jsx`, `sonner.jsx` | Radix, apertura controlada, descripción y callback. El éxito genérico actual puede desaparecer al desmontar | Una confirmación explícita que nombre la operación, cierre y retorno de foco, éxito único y fallo persistente |
| Ventas y fichas · `F/ventas/consulta-comercial.jsx`, `F/ventas/ventas-vendedor.jsx`, `F/ventas/importes-venta.jsx` | `Ventas` compartida con Administración, `ResultadosVentas` y `Autoria` internos, recibos dentro de venta. En Finanzas no se pasa `alFiltrarAtencion`, por lo que el selector de atención no se monta, aunque la API lo admite | Extraer solo presentación compartida donde haga falta. Activar filtros V01 sin alterar el consumidor administrativo. Reusar R02 tanto desde V02 como desde R01 |
| Mutación · `Operacion` en `F/ventas/consulta-comercial.jsx` | Comprueba red, CSRF, cuenta y rol, timeout de 18 s, UUID por contenido en estado local montado, sin retry. Descarta cuerpo de éxito. Error de transporte puede sonar a rechazo | Separar intención y consulta de estado, conservar resultado autorizado y evitar segundo envío. Mantener contratos y las invalidaciones existentes |
| Gastos · `F/finanzas/pagos-gastos.jsx` y `F/finanzas/GestionGastos.jsx` | `PagosGastos` recibe actor y pendientes, usa `Operacion` y revisión oculta. Gestión pertenece a Administración | Mantener pago total y reutilizar presentación. No montar el cliente de gestión ni controles de anulación. El listado carece de responsable, contexto y pagados |
| Corte · `F/finanzas/conciliacion.jsx`, `ResumenFinanciero.jsx` | `useConciliacion` por actor y filtros cada 20 s, campos numéricos de ámbito, solo cartera y Excel. Hay consumidores administrativos | Reagrupar criterios y corregir etiqueta de fecha del gasto. Mantener el contrato de los demás consumidores |
| Excel · `F/reportes/Reportes.jsx` y `libro-operativo.js` | `InformeVentas` usa `/ventas` paginada para vista previa e `/ventas/informe` para archivo. `crearLibro` protege texto y conserva enteros largos | Cargar el informe al abrir I01. Mantener corte y cartera en C01. No montar Reportes completo |
| Conexión y tema · `S/components/indicador-conexion.jsx`, `selector-tema.tsx`, `proveedor-tema.tsx` | `useEstadoConexion` consulta sesión cada 30 s con timeout de 5 s y puede devolver identidad nula con servicio accesible. Tema next-themes y menú Radix | Reusar cabecera, complementar con estado de la lectura. Sin cola financiera |
| PWA · `apps/web/public/sw.js` y `apps/web/public/sin-conexion.html` desde la raíz, `S/pwa/cola-local.js` y `S/pwa/deposito-indexeddb.js` | El Worker reconoce el pathname de B y entrega la apertura pública si falla la navegación. `ProveedorSesion` puede mantener la identidad abierta al perder red y tolera fallos de servicio para Vendedor | Conservar pathname y apertura pública incluso con filtros. No conectar la cola ni IndexedDB de Vendedor. Una sesión multirrol no habilita datos financieros sin servicio |
| TanStack Query · `S/lib/query-client.ts`, `F/ventas/cliente-comercial.ts` | Cliente global con reenfoque desactivado y un reintento por defecto. `usarFinanzas` valida resumen con Zod y revalida cada 20 s. El resumen no es caja | Configurar por consulta, compartir claves y señales, no modificar defaults ni multiplicar sondeos |

Laravel bajo `apps/api`. `C/` corresponde a `app/Http/Controllers/`. Prefijo comercial `/api/comercial` en `routes/api.php`, grupo `auth:web`, `VerificarCuentaDeConsulta` y `throttle:100,1`. JSON financiero privado sin almacenamiento. Consultar [permisos por acción](ME-PERMISOS.md#control-financiero-por-acción).

| Fuente implementada | Contrato efectivo, límite o discrepancia | Cambio propuesto |
| --- | --- | --- |
| `app/Models/User.php`, `C/MiSesionController.php`, `app/Http/Middleware/VigenciaSesionRecordada.php`, `ExigirCambioInicial.php` y `VerificarCuentaDeConsulta.php` | `GET /api/mi-sesion`, roles habilitados y versión. `cuenta_consulta` está ligada a Vendedor. `app/Servicios/AmbitoComercial.php` restringe asignaciones de ese rol | No enviar `cuenta_consulta` de Vendedor en Finanzas. Comprobar identidad vigente en la respuesta y antes del envío. Mantener revocación y prueba de cambio de cuenta |
| `C/ComercialController.php` · `ventasVisibles, consultar, agregado` | `GET /resumen` usa fechas de venta y todos sus abonos actuales. Devuelve operaciones, completas, pendientes, vendido, abonado, recaudado y saldo. Los campos extra de `propias` no corresponden al resumen global | Reutilizar consultas de ámbito e importes. No llamar a `/panel-vendedor` ni sumar páginas |
| `index, incluirAutoria, show, detalle` | `GET /ventas?historial=1` acepta page, desde/hasta, vendedor (hasta 150), vendedor_id positivo y `atencion=saldo-pendiente,abonos-por-confirmar,pagada` como alternativas. `buscar` por persona o línea, opciones e institución/ceremonia se aplican en la rama `propias`, incompatible con historial. Orden creación e ID descendentes. `GET /ventas/{venta}?historial=1&page=n` trae líneas y recibos con autores, admite solo atención de abonos pendientes. Inscripción ampliada solo en condición de Vendedor propio | V01 no ofrece búsqueda global por graduando sin contrato. Usar el nombre y ceremonia ya devueltos en R01. En V02 sin identidad autorizada mostrar autor y referencia, nunca consultar portales. Ampliación sujeta a 25 y 29 |
| `recibos, buscarEn` | `GET /recibos` global para Finanzas y Administración sin `propias`. `buscar` hasta 150 por nombre, serie o referencia, `estado=por-verificar` o `confirmado`, desde/hasta por registro, page. Devuelve nombre y ceremonia, importe, medio, serie, referencia, fechas, IDs y cantidad de líneas. Sin filtros de institución, ceremonia ni vendedor. Sin autor completo ni GET individual | F1 debe localizar de forma exacta un recibo fuera de la primera página. Endurecer y probar autorización explícita de lectura antes de apoyar R01 en ella |
| `operar` y `app/Http/Middleware/VerificarSolicitudComercial.php` | Venta y abono exigen Vendedor, confirmación exige Finanzas. La comprobación forzada del token para rutas de ventas no enumera el POST de gasto | Mantener la separación. Acreditar en F3 protección de identidad entre pestañas en pago antes de sustituir el flujo, sin presuponer idéntica cobertura |
| `C/PagosGastosController.php`, `C/GastosController.php`, `app/Actions/ConsultarGastos.php`, `app/Models/Gasto.php`, `app/Policies/GastoPolicy.php` | `GET /gastos/pendientes?page=n` solo Finanzas, página 1–100.000, fecha desc, id asc. `id,concepto,categoria,fecha,importe_cop,revision`. Sin Gastos o tabla devuelve `disponible:false`, pago responde 503. Gestión administrativa separada | Aprovechar `filtrar` y `whereNotExists`. No interpretar ausencia como pago. Separar consulta de resultado propio de un posible historial pagado |
| `C/ConciliacionController.php` | `GET /conciliacion` valida hasta hoy y IDs positivos `institucion_id,evento_id,ceremonia_id`, también ceremonia aunque el diagnóstico anterior la omitía. Devuelve filtros, corte, zona, generado_en y agregados transaccionales o `disponible:false` | Extraer cálculo compartido de caja para panel. Conservar filtros numéricos opcionales y etiquetas humanas hasta disponer de opciones autorizadas. Nunca obtenerlas con rutas administrativas |
| `informe` y `C/ReportesOperativosController.php` | `GET /ventas/informe` solo fechas, 1.001 filas de detección, transacción, máximo 1.000. `/api/administracion/reportes/{reporte}` exige Gate de gestión y políticas adicionales según informe | Mantener el máximo, sin descarga parcial, sin habilitar programación, recaudos, gastos o paquetes administrativos |
| `database/migrations/` terminaciones `000015_crear_gastos.php`, `000016_crear_operacion_comercial.php`, `000017_completar_operacion_administrativa.php` y `000022_agregar_lineas_de_venta.php` | `ventas`, `lineas_venta` únicas por posición y por paquete dentro de venta, `abonos` únicos por serie y referencia, `operaciones_comerciales` y `auditoria_gastos` con huella y resultado por actor/UUID. `pagos_gastos` tiene PK gasto_id. Cuenta histórica por ID, nombre y estado leídos hoy | Mantener históricos, no reconstruir roles pasados ni mezclar auditoría administrativa con consulta. No se prevé migración en F1. Confirmar esquema aplicado antes de probar |
| `tests/MySql/` · `SesionTest`, `ConsultasVendedorTest`, `HistorialVendedorTest`, `VentaMultipaqueteTest`, `OperacionComercialTest`, `GastosTest`, `PagoGastoConcurrenciaTest` | Cobertura previa de sesión, ámbito, seis cifras, rotación y pago. [ME-VEN-08 C27 y D06–D08](../historial/ME-VEN-08.md#fase-c) documenta Chrome, HTTP 200/409, API, MySQL y Excel. [ME-CLOSE-VEN](../historial/ME-CLOSE-VEN.md#concurrencia-focalizada) acredita carrera de pago | Añadir casos de la matriz por fase. Históricos reutilizables, sin ejecución funcional nueva ni aceptación de la propuesta |

**Hallazgo de autorización para F1.** En `recibos` la rama propia o sin rol global llama `limitarAlVendedor`, cuyo predicado restringe autoría y asignación pero no llama a `autorizar`. A diferencia de `ventasVisibles`, no se observa ahí la comprobación explícita de rol Vendedor y flag. El middleware de cuenta solo interviene con su parámetro. Es una diferencia estática pendiente de prueba, sin afirmar exposición observada. Exigir la concesión íntegra antes de leer y probar pérdida de rol con asignación conservada. El alcance F0 excluye corregir código.

### Arquitectura y contratos de construcción

React compone la vista con `PanelOperativo` y el cliente de sesión. Laravel es el único escritor y dueño de los agregados. Reutilizar los constructores de consulta existentes extrayendo únicamente la parte compartida de ámbito, sumas y corte. Base44, los portales y la copia local de Vendedor quedan fuera de este flujo.

**Delta de lectura propuesto en F1**, sujeto a revisión de alcance. No cambiar respuestas publicadas ni introducir otro catálogo o un segundo resumen administrativo.

1. `GET /api/comercial/panel-finanzas` solo para Finanzas activa, sin rol, actor, fecha ni filtros enviados. En una transacción de lectura fijar `hoy`, `zona`, `generado_en` y devolver `recibos {cantidad,por_verificar_cop}`, `cartera {pendientes,saldo_cop}`, `hoy_actividad {vendido_cop,recaudado_cop}` y `gastos {disponible,pendientes,pendiente_cop,resultado_caja_cop}`. En indisponibilidad prevista de Gastos devolver únicamente `disponible:false` en ese bloque. No ocultar una excepción de consulta con un total vacío. Importes como texto entero, conteos enteros no negativos. Reutilizar `importesPorVenta` sobre el ámbito global autorizado, `ConsultarGastos` y los predicados de fecha de C01. Un solo viaje para P01.
2. Para R02 añadir a `GET /ventas/{venta}?historial=1` el parámetro opcional `abono_id` UUID, exclusivo de Finanzas autorizada, incompatible con `page`, `propias` y `atencion`. En la misma lectura seleccionar ese abono de esa venta antes de paginar, con el mismo formato, autores y líneas. 404 si no pertenece. Sin parámetro se preserva V02 y su paginación. Adjuntar al contexto de R02 el nombre y la ceremonia ya autorizados de la fila de R01. Desde V02, si se requiere el mismo contexto, proyectar en ese recibo los mismos dos campos de `recibos` bajo idéntica concesión. No añadir documento, teléfono, correo ni inscripción. Mantener ingreso por ficha vigente hasta acreditar paridad.
3. Usar consultas de TanStack Query con prefijo `['comercial', actorId, 'finanzas', recurso, filtrosNormalizados, pagina, seleccion]` y conservar las claves compartidas de conciliación e informe. `enabled` solo con sesión, vista activa y rango válido, `gcTime:0`, `retry:false`, cancelar por señal. Revalidar al montar, volver a foco, reconectar y cada 20 s solo en la vista visible, sin solicitudes simultáneas redundantes. Medir retraso y carga bajo el límite de rutas. Sin duplicar datos en estado React. Al cambiar cuenta cancelar, retirar resultados y rechazar respuestas tardías, aun entre pestañas. Mutaciones manuales sin suspensión en cola. Invalidar comercial del actor, conciliación e informe tras éxito o incertidumbre. Releer detalle y bandeja. Las demás sesiones se actualizan por revalidación.
4. Agrupar subconsultas antes de unir. Paginación estable por fecha e ID, selección por ID completo. Cargar autores y relaciones en conjunto, buscar líneas con existencia o consulta por lote. Comparar número de consultas con 1 y 25 filas, revisar planes antes de plantear índices. Ninguna modificación de esquema está autorizada por F0.

**Dinero y control.** Aplicar [Dinero](ME-BUSINESS-RULES.md#dinero). Una fila por venta, líneas históricas independientes en orden, respaldo del encabezado en legado. Pesos enteros, sin parseFloat ni redondeo. Usar SUM y diferencia exacta en SQL, DECIMAL con signo para caja y cadena decimal por API. Formatear con BigInt. Las referencias son texto incluso con ceros iniciales.

| Campo de venta | Fuente autoritativa | Control COP | Tras confirmar 80.000 |
| --- | --- | ---: | ---: |
| `precio_cop` | `ventas.precio_cop`, validar contra dos líneas de 320.000 y 180.000 | 500.000 | 500.000 |
| `abonado_cop` | Suma de `abonos.importe_cop` agrupada por venta | 200.000 | 200.000 |
| `recaudado_cop` | Misma suma solo con `confirmado_en` presente | 120.000 | 200.000 |
| `por_verificar_cop` | Registrado menos confirmado | 80.000 | 0 |
| `saldo_cop` | Vendido menos confirmado | 380.000 | 300.000 |
| `maximo_cop` | Vendido menos registrado | 300.000 | 300.000 |

Cotejar ID completo, fila de `ventas`, suma de líneas y agrupación de recibos por separado en MySQL. Comparar seis cadenas de lista, detalle y fila del informe con la ficha en React y las seis columnas de Registros en Excel por nombre, no por posición. El resumen global no trae máximo ni por verificar. C01 acredita solo conceptos equivalentes al mismo corte. Probar 300.001 rechazado y 300.000 aceptado en copias independientes del caso con Vendedor habilitado. Tras registrar el último abono el máximo queda en cero y el saldo solo cambia al confirmar.

**Conciliación.** Rango civil inclusivo de Bogotá. Para instantes, desde medianoche local inclusive hasta medianoche siguiente al corte exclusiva, convertido a UTC. Para fechas civiles comparar días sin desplazamiento. Sin desde, incluir historia anterior. Sin hasta, hoy. La selección por institución, evento y ceremonia es intersección de filtros. Ventas por inscripción → ceremonia → evento, gastos por vínculo directo o ceremonia según `ConsultarGastos`. Un gasto general no se distribuye entre ceremonias. Un resultado sin coincidencias no prueba que exista la entidad.

| Datos de C01 | Criterio Laravel |
| --- | --- |
| `ventas, vendido_cop` | Conteo y precio histórico por `ventas.created_at` del período |
| `abonado_cop` | Importe de abonos por `created_at` dentro del período |
| `recaudado_cop` | Importe por `confirmado_en` en el período, incluso para venta o abono anterior |
| `abonos_pendientes, por_confirmar_cop` | Cantidad e importe registrados en el período y sin confirmar al corte, incluidas confirmaciones posteriores. No restar flujos de fechas diferentes |
| `cartera_cop` | Todas las ventas hasta el corte menos confirmaciones hasta el corte, sin límite inferior y sin las ceremonias canceladas hasta el corte |
| `cartera_cancelada_cop` | El mismo cálculo solo para las ceremonias canceladas hasta el corte. No suma en la cartera ([pregunta 71](ME-PREGUNTAS-ERNESTO.md)) |
| `gastos_registrados_cop, gastos_anulados_cop` | Fecha civil `gastos.fecha` del período, separar vigentes al corte de anulados antes del límite exclusivo. No usar `created_at` ni fecha de anulación como fecha del gasto |
| `gastos_pendientes_cop` | Vigentes de ese período sin pago efectivo hasta el corte |
| `gastos_pagados_cop` | Suma del gasto por `pagos_gastos.fecha_pago` del período incluso si es anterior la fecha del gasto. `confirmado_en` indica cuándo se dejó constancia |
| `resultado_caja_cop` | Recaudo confirmado menos gastos pagados en el período. Puede ser negativo. No mide ganancia neta ni efectivo entregado |
| `gastos_por_categoria, recaudos_por_medio` | Hasta cinco grupos por importe en cada serie. No son el total. Visualización P2 |

Ejemplo de desfase para la revisión. Un recibo de 80.000 registrado el 12 y confirmado el 13 sigue por verificar al corte del 12. El día 13 aporta 80.000 de ingresos y cero de registro nuevo. Un gasto de 40.000 del 12 pagado el 13 aporta 40.000 de egresos el 13. Caja del 13 en este ejemplo aislado, 40.000. Un pago registrado después con fecha civil anterior puede cambiar una consulta histórica. El corte es un cálculo al momento de generar, sin acta congelada.

**Exportación.** I01 genera `ventas-AAAA-MM-DD.xlsx` con filas y totales de la misma transacción, fechas de venta, nombres históricos, ID y los seis importes actuales de cada venta. La vista previa puede cambiar entre lectura y descarga. Mostrar hora y filtros del archivo. Si se superan 1.000 filas indicar «Acota las fechas a 1.000 ventas o menos», mantener selección y no generar archivo, también ante 422 tardío. Si un solo día supera el máximo, diferir la descarga de ese grupo y registrar la necesidad. C01 exporta indicadores, valor y criterio como `conciliacion-…` o únicamente cartera como `cartera-…`, con filtros, zona y corte. No aplica el límite de filas de ventas a estos indicadores. Mantener hojas Registros y Resumen, neutralización de fórmulas y texto exacto para más de 15 dígitos o conversión insegura. Revalidar autorización y cálculo antes de descargar, impedir uso de datos caducados. Ninguno ofrece extracto individual de gastos pagados.

### Operaciones e interrupciones

- **R03.** `POST /api/comercial/ventas/{venta}/abonos/{abono}/confirmacion` recibe exclusivamente `operation_id` UUID. Transacción con hasta tres intentos internos, bloqueo de actor, versión de sesión, permiso, venta, búsqueda de operación por actor y UUID, bloqueo del abono de esa venta en operación nueva. Rechazar registrador propio (403) o ya confirmado (409). Escribir confirmador e instante y guardar en `operaciones_comerciales` huella y resultado `{venta_id,abono_id,accion:"confirmar"}`. Éxito 200. No hay campo de revisión de abono ni importe editable.
- **G03.** `POST /api/comercial/gastos/{gasto}/pago` recibe `operation_id` UUID, `revision` 1–4.294.967.294, `fecha_pago` ISO desde 1000-01-01 hasta hoy Bogotá, `medio` opcional hasta 50 y `referencia` opcional hasta 120. No exigir posterioridad frente a fecha de gasto sin regla. Misma protección transaccional de actor y versión, bloqueo del gasto, responsable distinto, comprobación de operación en `auditoria_gastos`, gasto sin anulación ni pago y revisión exacta. Insertar pago único, incrementar revisión, auditar `pagar`. 200 con `data` que incluye ID de gasto, fecha efectiva, confirmador, instante, medio, referencia, importe y revisión. Registrar un pago ya hecho no ejecuta una transferencia.
- **Intención.** Revisar → aceptar una vez → fijar antes del envío en memoria actor, ruta, UUID y cuerpo exacto → procesando → confirmado, rechazo conocido o resultado desconocido. Bloquear doble activación sin esperar el repintado. Tras un rechazo corregible conservar entradas y crear una nueva intención al cambiar contenido. UUID y huella por actor dentro del registro de operaciones correspondiente. En ambos POST el mismo intento autorizado recupera el resultado previo. Contenido diferente con el mismo ID da 409. Un nuevo UUID para un registro ya resuelto no lo confirma otra vez.
- **Respuesta perdida.** Con sesión e intención intactas, comprobar primero el registro. Si persiste incertidumbre, ofrecer reintento manual idéntico con aviso de que puede completar la operación. Un reintento POST puede escribir si el original no llegó. Nunca usarlo como sondeo automático. Tras reinicio, reingresar y buscar la serie y referencia en R01, cotejar estado, autor y momento con R02. Para un gasto, la desaparición de G01 puede significar anulación o pago. Sin prueba, solicitar cotejo a Administración y mantener la acción suspendida. No atribuirse un resultado de otro actor. Una consulta de resultados propios tras reinicio queda sujeta a decisión 30. No guardar cartera, contenido ni UUID en el dispositivo para resolverla.
- **E01–E06.** Aplicar [recuperación en línea](ME-PWA.md#recuperación-de-finanzas-en-línea). 401 o revocación retira datos y pide ingreso. 419 exige renovar protección y revalidar identidad antes de un intento manual. 403 exige revisar sesión y permiso, distinguir autor propio con sesión vigente y retirar contenido que ya no corresponda. 404 retira selección. 409 obliga a releer, mostrar estado y cotejar revisión, nunca actualizarla silenciosamente bajo la misma intención. 422 vincula error al campo. 429 respeta espera. Red, timeout, 5xx y servicio sin respuesta no prueban rechazo. Al volver, revalidar sesión y consulta antes de mostrar resultados actuales.


### Referencias de diseño

**Aprobación para F1 sobre `9e23898`.** Se mantienen orden, navegación y componentes de P01, R01/R04, R02/R05, V01/V02 y composiciones adaptables y estados aplicables. El visor incorpora los tres ajustes autorizados. P01 y E09 explican quién confirma los recibos propios. R02 aprovecha el ancho móvil para Confirmar recaudo. En R02/R05 y V02 la referencia humana y el autor preceden visualmente al ID abreviado. La identidad de consulta sigue siendo el UUID completo.

Abrir [finanzas-f0.html](finanzas-f0.html) desde el repositorio en un navegador moderno con los archivos de `apps/web/public` en su ubicación. La barra exterior permite escoger lámina, ancho (limitado al espacio disponible) y tema. Para ver el escritorio completo usar una ventana de 1.440 px o más. La URL admite, por ejemplo, [R03](finanzas-f0.html#R03). Solo cambia la presentación del visor. No hay sesión, red de negocio, almacenamiento de movimientos, simulación de persistencia ni botones operativos. El visor usa el logo e Inter locales, colores de `app/index.css` y símbolos Lucide. En construcción usar los componentes originales. Los casos alternativos muestran instantes distintos de la misma jornada o escenarios independientes.

| ID estable | Composición y lectura para aceptación |
| --- | --- |
| P01 | Cabecera y saludo, actualización, tres tareas en filas con importe alineado, tres indicadores de hoy y explicación de caja. La consulta de venta de control convive con otras dos ventas |
| R01, R04 | Dos pestañas, buscador y fechas de registro. Tabla Recibo, Graduando y ceremonia, Medio, Importe y Estado. Identificar el recibo mediante enlace de texto, con un solo foco por fila |
| R02, R03, R05 | Identidad y referencia en cabecera, datos del recibo a la izquierda y venta y líneas a la derecha, acción debajo. R03 repite referencia, graduando, medio, importe y venta, una decisión. R05 sustituye acción por constancia |
| V01, V02 | Filtros y tabla Venta, Vendedor, Vendido, Por verificar, Saldo. En detalle, líneas, matriz de seis cifras de tres por dos y lista de recibos con estado y acceso. En contexto usar «Volver a la venta» o «Volver a recaudos» según origen |
| G01–G04 | Lista Concepto, Categoría, Fecha del gasto, Importe y acción. G02 separa dato fijo de captura. G03 muestra pago completo, fecha, medio y referencia si existe. G04 conserva constancia devuelta, sin prometer acceso histórico posterior |
| C01, C02 | Corte y descarga, rango y ámbito, selector Solo cartera, caja junto a ventas y abonos, cartera junto a gastos. C02 conserva filtros y muestra el saldo acumulado y su criterio |
| I01, I02 | Encabezado con límite y población del archivo, rango, descarga y venta con seis cifras. Exceso sustituye descarga por explicación. I02 ilustra el primer registro de la página |
| E01–E03, E07, E10 | Sin coincidencias con limpieza, red ausente, servicio caído, carga con texto y esqueleto, vacío acreditado. Para cualquier vista que falle ofrecer reintento de lectura en contexto, mantener filtros, no mostrar importes anteriores como vigentes |
| E04–E06, E08, E09, E11 | Resultado incierto y consulta, revisión cambiada con formulario, sesión retirada sin información privada, éxito con datos revalidados, autor propio sin botón y pago desconocido tras reinicio. Si ya confirmó otra persona usar R05 y anunciar el cambio |
| M01–M04 | Menú de cuenta, navegación móvil, tema y última página. Probar nombre largo, teclado, cierre y selección. M04 representa una colección independiente de 28 recibos |

**Composición compartida.** FIN-UI-01 marco, FIN-UI-02 encabezado, FIN-UI-03 tareas e indicadores, FIN-UI-04 filtros, FIN-UI-05 listado y paginador, FIN-UI-06 ficha de importes, FIN-UI-07 confirmación y FIN-UI-08 estados. Estos IDs nombran composiciones de los componentes inventariados, no ocho componentes nuevos.

- Una columna desde 320 px, padding 16, separación vertical 24, huecos 12. A 640 px padding 24, bloques separados 28 y huecos 16. A 1.024 px sidebar fijo en su columna de 240, cabecera sticky de al menos 64, padding de página 32 y contenido máximo 1.600 centrado. Bajo 1.024 menú lateral Sheet hasta 320 o 90 % de ventana. Mantener nombre y rol accesibles incluso si se compacta la cabecera. En móvil, tarjetas con referencia arriba, etiquetas a la izquierda y valores a la derecha, acción al final. Cifras y textos largos pueden ocupar otra línea sin recortarse.
- Tableta de 820, navegación en Sheet, dos columnas para detalles y corte si caben, tres indicadores, filtros de mínimo 175 px, tarjetas en listas. Tabla desde 922 px de ventana si quedan al menos 720 px útiles, en otro caso tarjetas. Columnas de R01 en proporción 1 / 1,3 / 1 / 0,8 / 1. V01 en 1,55 / 1 / 0,9 / 0,9 / 0,9. G01 en 1,4 / 1 / 1 / 0,8 / 1. Tabla semántica con encabezados asociados, importes a la derecha. Un único árbol de controles accesibles por modo.
- Inter local 400/500/600/700, título 24 y 30 desde tableta, secciones 18, cuerpo 14, apoyo 12, valores 18–24, cifras tabulares. Tarjetas de radio 12, borde 1 y padding 16–20. Encabezado con acento inicial de 4. Lucide 16–20 centrado. Controles de al menos 44 × 44, fecha 46 con calendario al extremo derecho, entradas a 16 en móvil y 14 en escritorio, etiqueta persistente, acción principal rellena y secundaria outline. Diálogo hasta 480, margen 16, scroll interno y botones apilados en teléfono.
- Usar pares `background/foreground`, `card/card-foreground`, `popover/popover-foreground`, `primary/primary-foreground`, `interactivo`, `primary-suave`, `sidebar-*`, `input`, `border`, `ring` y estados `aviso, info, exito, error` con su superficie suave, icono y texto. Claro y Oscuro incluyen overlays, menú y lateral. Sistema sigue cambios del sistema en vivo, sin perder estado. Comprobar contraste AA, reducción de movimiento y ampliación del 200 %.
- Salto a contenido, título enfocable, orden visual, flechas en pestañas y menús, Tab contenido en diálogos, Escape cancela sin efectos y devuelve foco. Foco inicial en Cancelar en acciones sensibles, anillo visible de 2 px separado 2, ayudas por foco y puntero. Errores asociados al campo y alerta persistente. Anunciar carga, rango y cambios con estado accesible. Un único éxito ordinario por Sonner de unos cuatro segundos, constancia consultable en la ficha cuando exista. La referencia de éxito muestra el contenido del aviso.

### Roadmap y puertas de aceptación

| Fase y dependencia | Alcance, vistas y contrato | Riesgo, aceptación y exclusiones |
| --- | --- | --- |
| F0 · base integrada | Inventario, recorridos, fórmulas, matriz, decisiones y láminas. Ningún cambio funcional | Revisar con el propietario por ID. No activar rutas, cuentas ni operaciones |
| F1 · tras aprobación de F0 y verificación de entorno | En B montar PanelOperativo, perfil y navegación, P01, V01–02 y consulta R01/R04/R02/R05. Panel, localización exacta y control de lectura descritos arriba. Finanzas activa. Reubicar los componentes vigentes de confirmación, pagos, corte e informe en su contexto y dar acceso al detalle de venta que ya permite confirmar | FN01–FN11, FN24–FN29, FN32. Verificar cada enlace, filtros y acceso previo en paridad. Riesgos de lectura residual, actividad sin Gastos y pérdida de acciones al separar rutas. Si falta paridad conservar el acceso actual a Consulta comercial hasta sustituirlo. Sin nueva mutación, recuperación automática, controles P2 ni destinos vacíos |
| F2 · lecturas y selección exacta validadas | R02–05 y E04/E08/E09. Adaptar `Operacion` y `ConfirmacionAccion` al contexto, respuesta e intención. Solo Finanzas distinta del registrador. Mantener POST y bloqueos | FN12–FN16, FN24–FN27, FN30. Un resultado ante carrera o pérdida. Sin edición, confirmación parcial del recibo, reenvío automático ni cola |
| F3 · paridad F1 y controles de F2 | G01–04, C01–02, I01–02, E05/E11. Adaptar pagos, corte e informe compartidos, validación de revisión y exportación. Finanzas y permisos de consulta compartida de Administración | FN17–FN27, FN30. Sin doble pago ni mezcla de períodos, protección de pestañas probada. Sin pagados individuales, informes administrativos, segmentación, soportes ni cierre irreversible pendientes |
| F4 · P1 integrado | Ejecutar matriz aplicable, recorridos de todos los roles, entrega aislada y aceptación protegida. Solo correcciones autorizadas de integración | FN01–FN32. Resolver fallos críticos y declarar niveles pendientes por separado. No añadir P2 sin decisión, abrir PR, fusionar o desplegar por efecto de este plan |

### Matriz de aceptación

Todos los FN quedan **NOT TESTED en F0** para la aplicación futura. Cada fila se ejecuta y registra por separado según [protocolo](../engineering/ME-QA-PROTOCOL.md). L = lógica y componentes con respuestas ficticias, B = Laravel/MySQL aislado, I = integración React–Laravel–MySQL sin interceptar la operación, V = comparación visual, H = titular, D = dispositivo físico. Capturar entrada, actor, ambiente, SHA, comando, hora, respuesta, estado persistido pertinente, evidencia mínima y limitación por nivel.

**Escenarios preparados en el plan, sin crear datos.** A administrador, F y F′ operadores poblados de Finanzas, V y V2 vendedores con ámbitos distintos, VF y AF multirrol, X suspendido, cuentas separadas de Colaborador, Graduando, Institución e Inventario. Una cuenta temporal de automatización y otra de primer ingreso reservada intacta al titular. S1 venta de control con recibos A 000181 y A 000184. S2 tres ventas y cuatro abonos de la maqueta, gastos de 55.000 y 20.000 pendientes y 40.000 pagado. S3 ceremonia sin ventas, dos instituciones, homónimos, venta legada, autor suspendido, 26 recibos en una venta, 28 en la bandeja, 1.000 y 1.001 ventas. S4 desfase del 12 al 13 y variantes con caja negativa. Usar juegos separados para no contaminar totales.

| ID | Nivel | Actor, operación y criterio verificable |
| --- | --- | --- |
| FN01 | B I | F entra por B, cuenta temporal cambia contraseña una vez, VF elige panel, perfil vuelve a la misma vista y cierre invalida sesión. La cuenta del titular permanece intacta |
| FN02 | B I | X, sesión ausente, cambio obligatorio y rol retirado no obtienen datos ni escriben por URL directa. Comercio apagado impide uso financiero. Medir respuesta y filas antes/después |
| FN03 | B I | V sin rol tras rotación pero con asignación residual no lee recibos. Probar con y sin propias, bandera apagada y cuenta ajena. F solo usa su autorización global, VF en Vendedor solo ámbito propio |
| FN04 | B I | A consulta histórico, corte e informe pero no confirma ni paga. F no crea venta, abono, gasto ni asignación, no edita ni anula, no lee reportes administrativos. Otros cuatro roles sin concesión reciben denegación |
| FN05 | B I | F en S2 ve 3 recibos por 250.000, 2 gastos por 75.000, 3 ventas con saldo 900.000, vendido 1.020.000, confirmado 120.000 y caja 80.000. Cada acceso conserva criterio y población |
| FN06 | L I | F sin Gastos mantiene ventas y recibos, sin caja falsa. S3 vacío muestra ceros respaldados. En error o respuesta incompleta muestra ausencia y reintento |
| FN07 | L I | F busca 000184, nombre, serie y caracteres literales. Validar 300 ms, cancelación, fechas invertidas sin consulta, limpiar, pestañas independientes y página 1 tras filtrar |
| FN08 | B I | F abre recibo 26 de S3 desde búsqueda y desde V02. Se muestra el mismo ID y venta. Mezcla de venta y recibo da 404. Volver restaura página, filtro, foco y scroll |
| FN09 | B I | F y A por autor e ID tras cambio de nombre, rol y suspensión distinguen homónimos. V2 no hereda ventas. Se conservan autores, horas, líneas históricas y respaldo de venta legada |
| FN10 | L B I | A, V y F cotejan S1 en SQL, API, UI y Excel según tabla de control. Dos líneas por dos recibos no alteran importes. Comprobar también 20 líneas y recibos fuera de página |
| FN11 | B I | V prueba el máximo de S1 y rechazo de 300.001. F solo consulta. Cambiar precio del catálogo deja el histórico intacto |
| FN12 | B I | F confirma A 000184 de S1, recibe 200, una operación, autor y seis importes posteriores exactos. Con el último abono por 300.000 registrado, confirmar deja saldo y máximo cero |
| FN13 | B I | VF autor del recibo no confirma su registro aunque cambie de panel. AF responsable del gasto no lo paga. 403 sin efecto. F distinto sí puede |
| FN14 | L B I | F cancela o encuentra medio, referencia o importe discrepante. Cero POST. Doble activación tras cotejo correcto produce una intención y un resultado |
| FN15 | B I | F y F′ en procesos independientes sobre el mismo recibo, dos UUID. 200/409 y un confirmador. Repetición idéntica por ganador devuelve original. Otra ruta válida con igual UUID da conflicto |
| FN16 | B I | Perder respuesta tras commit y antes de envío en escenarios separados. F coteja y si procede reintenta con intención idéntica. Reinicio recupera por referencia, sin segundo movimiento. Revocar antes de reintento impide recuperar |
| FN17 | B I | A registra gasto, F paga S2 con fecha válida, opcionales vacíos o referencia con ceros. 200, una fila de pago y auditoría, revisión incrementada. A ya no puede editar ni anular |
| FN18 | L B I | F prueba fecha futura Bogotá, inválida, medio de 51 y referencia de 121. Validación local y 422 directo sin pago. Conservar valores corregibles. Cambio de revisión o anulación exige cotejo tras 409 |
| FN19 | B I | Dos operadores pagan el mismo gasto concurrentemente. 200/409, PK y auditoría únicas. Repetición idéntica recupera, fecha diferente con mismo UUID da 409. Reinicio ambiguo muestra E11 |
| FN20 | B I | F y A comparan S4 a las 23:59:59 y 00:00 locales, confirmación tardía, pago retroactivo y anulación posterior. Verificar acumulado previo, caja negativa y cinco grupos como máximo |
| FN21 | B I | F filtra institución, evento y ceremonia juntos y por separado. Gasto directo del evento no se reparte por ceremonia. Verificar rango abierto, inválido y corte futuro |
| FN22 | B I | F descarga 1.000 ventas, luego 1.001 incluso por cambio posterior a la vista previa. Segundo caso 422 sin archivo parcial. Fechas explícitas y sin fingir filtro de autor. V denegado |
| FN23 | L I | F compara Registros y Resumen de ventas, corte y solo cartera con respuesta y SQL. Texto que empieza por fórmula, enteros mayores de 15 dígitos y signo conservados, sin fórmula ejecutable |
| FN24 | L I | F pierde red y luego solo servicio, con pantalla abierta y arranque frío. Sin consulta privada persistida, exportación, cola ni confirmación local. Recuperar sesión y refrescar al volver |
| FN25 | B I | F sufre 401, 403, 419, 429 y 503 en escenarios distintos. Suspensión, cambio de rol o cuenta entre pestañas y respuesta tardía no muestran datos cruzados ni atribuyen pago al actor equivocado |
| FN26 | L I | F navega con Atrás, Escape y menú móvil, cambia tema y vuelve del perfil. Foco y selección restaurados, sin reenviar. Plantar formulario recuperable con error de campo y conservar entrada |
| FN27 | V I | Vistas P/R/V/G/C/I y estados E/M en 320, 390, 820, 1.024 y 1.440, ambos temas y Sistema con cambio en vivo, texto 200 %, nombres y COP extremos. Comparar con ID aprobado, medir contraste, controles de 44 y calendario derecho |
| FN28 | V I D | Teclado, lector, navegación por encabezados, flechas, foco visible, diálogo sin fuga, anuncio único, zoom, orientación y teclado táctil. Separar emulación de Android e iOS físicos |
| FN29 | B I | Medir consultas para una y 25 filas sin crecimiento por fila, solicitudes desplazadas, foco, dos sesiones y cadencia real frente a 20 s. Verificar que panel no descarga listas ni informes completos |
| FN30 | I | A programa, asigna y registra gasto. V vende y abona. F verifica, paga, concilia y exporta. A coteja y rota vendedor. Verificar regresión de informes, paneles, identidad y copia local exclusiva de Vendedor |
| FN31 | I D | Graduando e Institución entran y vuelven al portal correspondiente, Colaborador conserva su recorrido e Inventario no gana destino. Cambiar cuenta y actualizar Worker sin mostrar cartera ni perder operaciones autorizadas ajenas a Finanzas |
| FN32 | H | Titular valida alcance y láminas por ID antes de F1. En F4 usa cuenta reservada y poblada para S1, una discrepancia y una interrupción. Registrar por separado aceptación estética, operativa y decisiones pendientes |

**Entrega futura.** Preparar accesos ficticios en almacén protegido y un manifiesto sin secretos con origen, esquema aislado, versión, flags, inicio y recuperación. No consumir la cuenta reservada. El titular compara A 000184, seis cifras y corte, prueba Cancelar y revisa la incertidumbre en una copia independiente. Ningún PASS de backend, render o fidelidad sustituye su aceptación.

### Evidencia y puntos de control de F0

| Control | Verificación y resultado | Límite |
| --- | --- | --- |
| F0-01 · Inicio | **PASS**. `git rev-parse --show-toplevel`, `git worktree list`, `git status -sb`, `git ls-remote origin` y metadatos de GitHub #31. Un worktree limpio, `develop` local y remoto en `041a982`. El árbol coincide con `d1c150d` y la integración tiene un padre. `git switch -c feat/finanzas-base develop` | Aceptación previa detenida, sin escucha local en 5258, 8058, 8059, 3358 ni 3328. Flags efectivos, esquema aplicado y sesión **NOT TESTED**. Sin leer entornos ni iniciar servicios |
| F0-02 · Operación autorizada | **PASS**. `rg` y lectura de rutas, controladores, componentes, migraciones versionadas y pruebas. Solo diez documentos, el visor y dos PNG en el alcance de Git. IDs 1–28 intactos | Diagnóstico estático y evidencia histórica. No hubo observación de un turno real |
| F0-03 · Referencias | **FAIL** inicial en revisión visual del salto de la marca en escritorio. Corregido y **PASS** en la nueva muestra. Chrome local aislado, `node qa.local/f0-fin/check.cjs`. 31 láminas × 320, 390, 820, 1.024, 1.366 y 1.440 px × Claro, Oscuro y Sistema. 558 renderizados sin error de ejecución, símbolos ausentes ni exceso de ancho detectado con tolerancia de 2 px por elemento | Inspección visual por muestra, no aprobación estética ni verificación exhaustiva de contraste, lector, zoom o cambio de Sistema en vivo. Reproducir con el visor y sus selectores. El ejecutor y perfil de Chrome quedan fuera de Git |
| F0-04 · Entrega | **PASS** documental. `git diff --cached --check` y `node qa.local/f0-fin/review.cjs` para rutas, enlaces, tablas, IDs y archivos permitidos. `git check-ignore` para exclusiones. Evidencia versionada en las dos muestras enlazadas al inicio | QA local aislado en D, `qa.local/f0-fin`, unos 25 MB con perfil regenerable y muestras. Espacio libre observado antes y al verificar, C 170,69 y 170,69 GB, D 918,27 y 918,25 GB. Sin unidad E ni limpieza de datos |
| F0-05 · Funcional | **NOT TESTED**. No se ejecutaron PHPUnit, migraciones, integración, pruebas de aplicación ni dispositivos físicos. Tampoco se crearon cuentas | La revisión del alcance y el diseño corresponde al propietario. F1 pendiente. Sin dictamen funcional, PR ni autorización de producción |

### Entrega de ME-FIN-F1

**14 de diciembre de 2026.** El propietario autorizó F1 en `feat/finanzas-base` sobre `9e23898271ef51d5d25fab42d4f2cedaaaae5635`. El alcance aprobado y las tres precisiones constan en [Referencias de diseño](#referencias-de-diseño). Checkpoints funcionales `4eaa68b` y `85db848`. La evidencia anterior de F0 es histórica.

#### Qué se puede revisar

Entrar en Finanzas y abrir la primera tarea de P01. Buscar `000184` y cotejar Lina Prado, Ceremonia Norte, serie A, transferencia y 80.000 COP. En «Ver venta» comprobar Grado clásico por 320.000 y Álbum por 180.000, los seis importes y ambos recibos. Abrir A 000181 para consultar quién confirmó. Regresar a la búsqueda. Para conservar el escenario de revisión, cancelar el diálogo al probar la acción. En Ventas y cartera probar Con saldo y abrir Informe de ventas. En P01 comparar los gastos por pagar acumulados con los pagos efectivos del día en Conciliación.

- **Panel y navegación.** `pages.config.ts` monta `features/finanzas/panel-finanzas.jsx` en B. Se reutilizan `ProveedorSesion`, `PanelOperativo`, `EncabezadoOperativo`, `IndicadoresPanel`, menú superior, tema, conectividad, Sheet y Mi perfil. Volver desde el perfil financiero recupera la entrada anterior. Los enlaces de P01 restauran posición y foco al volver. Cada monto se recibe de Laravel. Si falta Gastos se retiran sus destinos y caja, y se conserva el confirmado como dato sin enlace al corte indisponible.
- **Bandejas y fichas.** `movimientos-finanzas.jsx` usa pestañas, `useFiltrosAutomaticos`, campos, estados, `Paginador`, `ImportesVenta`, `fechaColombiana` y `formatoCOP`. Filtros y destinos según la tabla de F0. Las fechas completas y el reloj siguen el formato compartido colombiano, con reflujo en móvil. `foco` solo acepta para enfoque los dos indicadores de corte de P01. Tabla desde 922 px si caben 45 rem. Las fichas conservan líneas y autor histórico por ID. El nombre mostrado es el asociado actualmente a esa cuenta. No existe una instantánea nominal en cada movimiento.
- **Paridad.** Se retiró la envoltura antigua de Consulta comercial. Se conservan `Ventas` de Administración, `Operacion` y `ConfirmacionAccion` en R02, `PagosGastos`, `Conciliacion` e `InformeVentas`. El informe toma las fechas, sin aplicar autor ni estado. La columna de registro del archivo mantiene el instante SQL UTC del contrato existente. La aplicación lo presenta en Bogotá. El cotejo monetario usa el UUID. No hay cambios en contratos de escritura, esquema, dependencias, Service Worker o permisos de exportación.
- **Lecturas.** `consultas-finanzas.js` utiliza el cliente de sesión, AbortSignal, TanStack Query por actor, recurso, selección y criterios, sin reintentos automáticos de error inmediato. Actualización de P/R/V activas cada 20 s, al reenfocar y al recuperar conexión. Respeta Retry-After en la consulta limitada. Sin sumar filas ni mostrar el dato anterior tras un fallo. Valida estructura y pareja solicitada antes de presentar el detalle. El historial del navegador contiene criterios públicos y una clave opaca. El contexto privado vive en el cliente de consultas y puede expirar por inactividad. Si se pierde, se informa el restablecimiento. No hay almacenamiento de cartera ni cola financiera.
- **Servidor.** `ComercialController` implementa los dos deltas de [arquitectura](#arquitectura-y-contratos-de-construcción). `GET /api/comercial/panel-finanzas` exige F vigente y Comercial. Los únicos datos de entrada usados por el cliente son de comprobación de sesión. El cálculo de negocio no acepta una cuenta como ámbito. Transacción de lectura, acumulados por venta y día local en intervalo semiabierto. `ConsultarCaja` comparte sumas, resta exacta, confirmaciones y pagos con el corte. `ConsultarGastos::pendientesDePago` comparte criterio con la bandeja. `GET /api/comercial/ventas/{venta}?historial=1&abono_id={uuid}` exige F, excluye `propias`, `atencion` y `page`, devuelve la venta y un recibo en `recibos.data`, con `nombre` y `ceremonia` en la venta. 404 al mezclar IDs. 422 ante combinación inválida. Sin selector sigue la paginación previa. `VerificarCuentaDeConsulta` contrasta `cuenta_finanzas` opcional con ID y rol de sesión. No sustituye la autorización del controlador.

#### Verificación y reproducibilidad

- **Preflight PASS.** `git rev-parse`, `git worktree list`, `git status -sb`, `git ls-remote` y consulta del PR #31. Raíz y worktree únicos en D, rama limpia y sincronizada en `9e23898`, antecedente `041a982` integrado. `git check-ignore` confirma exclusión de QA. Sin lectura de valores de archivos de entorno. Sin cambios en bases anteriores.
- **Laravel/MySQL.** `FAIL` inicial en FN03 y seis fallos en la primera regresión con datos sintéticos preexistentes en 3359, incluido un gasto de 10.000 COP. Se preservó ese esquema. `PASS` en MySQL aislado limpio 3362 antes de poblar. PHP 8.5, PHPUnit 12, `php vendor/bin/phpunit --do-not-cache-result --filter 'FinanzasTest|VentaMultipaqueteTest|HistorialVendedorTest|OperacionComercialTest|ConsultasVendedorTest|GastosTest' tests/MySql` con resguardos de `CasoMySql`, 20 pruebas y 1.122 aserciones. Repetir solo en un esquema desechable vacío con roles. `php -l` en ocho archivos, ESLint de los JS/JSX afectados, `npm run typecheck` y build Vite aislado en D dieron `PASS`. Advertencias heredadas de antigüedad de datos de navegadores.
- **Integración y revisión.** Solo se aplicaron las 26 migraciones existentes y el catálogo de roles en los dos datadirs nuevos, 0 pendientes. React compilado → Laravel → MySQL `masterexpress_control_test`. Pruebas en 5263/8063 y variante sin Gastos 5262/8062, ambas en 3362. Servicios de prueba detenidos tras verificar. Revisión separada en [127.0.0.1:5261](http://127.0.0.1:5261/comercial/finanzas), PHP 8061 y MySQL 3361 en loopback. Comercial, Catálogo, Eventos, Graduandos y Gastos activos. Entorno testing, correo en memoria, sesiones en base. El conjunto del 14 de diciembre tiene 28 ventas, 54 recibos y tres gastos. La actividad diaria cambia al pasar la medianoche de Bogotá. Los pendientes permanecen mientras no se operen.
- **Entrega local.** En PowerShell 7 desde la raíz ejecutar `pwsh -NoProfile -File .\qa.local\fin-f1\entorno.ps1 Iniciar` para reanudar y `pwsh -NoProfile -File .\qa.local\fin-f1\acceso.ps1 -Cuenta finanzas` para la cuenta poblada. Sustituir `finanzas` por `titular` para el primer ingreso reservado. DPAPI del usuario local, contraseña al portapapeles. Manifiesto y capturas reales P01, R01, R02, R04, R05, V01 y V02 en `qa.local/fin-f1` fuera de Git. Referencias del visor y dos muestras versionadas. HTML servido con el mismo SHA-256 que el build local. Evidencia PNG inferior a 2 MB. Espacio libre en GB decimales antes y tras QA, C 171,27 y 170,40, D 918,25 y 917,47. E ausente.

#### Resultados de la matriz en F1

Cada PASS corresponde únicamente a la comprobación descrita. La [matriz completa](#matriz-de-aceptación) conserva las obligaciones de fases posteriores.

| ID | Evidencia y resultado | Límite o próxima comprobación |
| --- | --- | --- |
| FN01 | PASS. Cuenta temporal de prueba cambió clave y reingresó. Selector VF y cambio de panel, perfil y retorno, salida 204 y lectura 401 después del cierre | El formulario de ingreso puede aparecer antes de terminar la salida remota. Titular sigue con cambio pendiente |
| FN02 | PASS en lecturas. Sin sesión 401, clave temporal y suspensión 403, Comercial desactivado 503, admin y V redirigidos en React | NOT TESTED todas las variantes de escritura con revocación durante la acción |
| FN03 | FAIL previo. Rol retirado con asignación residual y Comercial apagado daban 200. PASS tras iniciar `recibos` con `ventasVisibles`, 403 y 503. V propio y ajeno, VF, A/F, filtros, cuenta errónea, arreglos y `propias` ausente, 0 y 1 | Se mantiene el ámbito global provisional de F |
| FN04 | PASS. A consulta corte, informe e histórico, confirmación y pago 403. F recibe 403 en venta, abono, asignación, crear, editar y anular gasto y reporte administrativo de recaudos. Los otros cuatro roles reciben 403 en panel y recibos | Pruebas adicionales vía kernel Laravel en transacción revertida. Sin generalizar a todos los endpoints administrativos |
| FN05 | PASS. 3 por 250.000, 2 por 75.000, 3 por 900.000. Día 1.020.000, 120.000 y 80.000. Se recorrieron los seis accesos, fechas, estado, población y focos del corte | Reloj Bogotá, comprobado el día de siembra |
| FN06 | PASS. Gastos apagado real. Con cartera saldada y reloj de prueba al día siguiente Laravel devolvió todos los ceros. E10, respuesta incompleta y fallos simulados en Chrome. Con PHP detenido se retiraron las cifras | La presentación de E10 se probó por respuesta controlada |
| FN07 | PASS. Nombre, referencia, literal %, fecha invertida sin GET, limpieza, pestañas independientes y reinicio de página. Una búsqueda tras dos entradas separadas por 120 ms, espera de 300 ms y cancelación registrada | Serie H comprobada en los resultados. No hay filtros de institución ni graduando global en V01 |
| FN08 | PASS. H 000001, recibo 26 de una venta, mismo UUID desde búsqueda y página 2 de V02. Mezcla 404. Retorno desde perfil y Atrás. En móvil se recuperaron la fila y los 4.648 px de desplazamiento | Tras recarga se descarta la selección privada |
| FN09 | PASS. HistorialVendedorTest, venta legada, detalle de cuenta suspendida y dos homónimos tras renombrar en transacción. A y F diferenciaron ambas cuentas por ID. Reasignar no transfirió autoría | No se deduce el nombre anterior al cambio |
| FN10 | PASS. F comparó UI, API, SQL y XLSX por la misma venta. En el orden vendido, registrado, confirmado, por verificar, saldo y máximo, antes `500000 / 200000 / 120000 / 80000 / 380000 / 300000` y después `500000 / 200000 / 200000 / 0 / 300000 / 300000`. A y V vieron el detalle posterior. Otra venta de 20 líneas sumó 5.620.000 en Laravel | S1 sintética de 320.000 + 180.000, sin alterar la prueba multipaquete histórica. NOT TESTED matriz completa de Excel por rol y 20 líneas en pantalla |
| FN11 | PASS. V recibió 422 por 300.001 y 201 por 300.000. Cambio de precios conservó ambas líneas originales y total. Transacción revertida | F carece de acceso a registrar ese abono |
| FN24 | PASS. Sin red en ficha se ocultó la operación, cero POST, retorno con sesión y detalle revalidados. En frío con origen detenido se sirvió la pantalla pública. Caché del Worker con cuatro recursos públicos. API caída distinguida de falta de red | La emulación de red solo sobre la pestaña dio una apertura vacía. Se repitió deteniendo el origen de pruebas para incluir el Worker. NOT TESTED pérdida de respuesta de escritura |
| FN25 | PASS en consulta. 401 real tras retirar cookies, 403 y 503 en servidor, 403/419/429/503 simulados en React, espera y relectura. Salida desde segunda pestaña durante lectura retrasada y entrada de V sin detalle anterior | NOT TESTED rotación entre validación y escritura y atribución de pago durante carrera |
| FN26 | PASS. Atrás, perfil, Sheet, Escape, flechas de pestañas, foco de fila y diálogo. Cancelar sin envío, retorno al activador | NOT TESTED preservación de formularios de pago ante todos los errores de F3 |
| FN27 | FAIL inicial de ancho táctil al ampliar en 1.024. PASS tras consultar ancho útil. Siete vistas × cinco anchos × dos preferencias en Sistema × texto 100/200 %. Cambio explícito Claro/Oscuro/Sistema. Sin desborde de página ni controles medidos bajo 44 en la muestra final. Contraste mínimo medido de texto sobre fondo sólido en contenido 5,28:1. Caja extrema negativa simulada en 320. Visor actualizado, 558 combinaciones sin errores | Inspección de composición por muestras. NOT TESTED todas las combinaciones de nombres extremos, estados, superposiciones, G/C/I definitivas y aceptación estética |
| FN28 | PASS en teclado Chrome. Inicio en Cancelar, Tab a Confirmar, Escape vuelve sin envío, retorno del menú móvil y foco de corte | NOT TESTED lector, dispositivos Android/iOS, orientación física, teclado táctil ni zoom nativo de cada plataforma |
| FN29 | PASS. Conteo SQL estable en lecturas de 1 y 25, un GET comercial para P01, cancelación de búsqueda con latencia y dos lecturas separadas por unos 20,1 s. Dos pestañas sin mezcla de actores | NOT TESTED carga sostenida de muchas sesiones ni todos los patrones de reenfoque |
| FN32 | PASS de autorización de alcance y referencia F1 por instrucción del propietario | NOT TESTED aceptación estética y operativa del producto. Reservar primer ingreso |

**Siguiente puerta.** FN12 tiene evidencia parcial de un POST 200 en el flujo anterior. FN12–FN23 y FN30–FN31 continúan abiertos. La coexistencia de pagos, confirmaciones, corte e informe no acredita los ciclos especializados. F2 deberá abordar intención, concurrencia, respuesta incierta, revocación y recuperación manual del recaudo según FN12–FN16. Mantener las decisiones comerciales abiertas, en particular 25, 29 y 30. No se añadieron preguntas ni se modificaron IDs. Sin PR, merge, despliegue ni inicio de F2.

### Plan de ejecución ME-FIN-F2

Finanzas coteja el recibo exacto y su venta con el dinero recibido. R03 muestra el contexto que ya existe y permite cancelar ante discrepancias. Laravel conserva la autorización, el bloqueo, la separación de actores y la auditoría comercial. El navegador mantiene la intención en memoria por cuenta y recibo mientras verifica la sesión. Si el POST queda sin resultado verificable, ofrece consultar primero. Un resultado confirmado muestra autor y fecha oficiales. Si sigue pendiente, solo un gesto explícito repite el mismo cuerpo. Después de un reinicio se localiza el recibo por referencia. La cuenta reservada y la venta de revisión se mantienen en la base de aceptación. F2-01 a F2-30 se verifican en una base separada, con dos procesos para concurrencia y una interrupción posterior al commit real para recuperación.

### Entrega de ME-FIN-F2

**14 de diciembre de 2026.** Base local y remota `d01447a23c5b685d1a49db87eb2ffcecc30ec31f` en `feat/finanzas-base`. Base común con develop `041a9826f9f70ae74c4353b0beeff75ba9aeb87a`. Preflight limpio. F2 se limita a recaudos y al comportamiento de sesión y consultas que necesitan. Continúan abiertas las preguntas 25, 29 y 30. El ámbito global provisional, las restricciones de Finanzas y los contratos de gastos conservan sus reglas.

#### Implementación y evidencia

- El flujo anterior retenía la intención en el componente, dependía del siguiente renderizado para bloquear una segunda activación y podía indicar que no se confirmó aunque el servidor ya hubiera escrito. Ahora la ficha, el diálogo y la consulta exacta usan una intención por cuenta y recibo en memoria del panel, con bloqueo síncrono y cancelación al abandonar la identidad. Si se pierde la intención tras salir o reiniciar, se localiza el movimiento por referencia.
- R03 reutiliza `ConfirmacionAccion` con contexto de venta, graduando, referencia, importe y medio. El foco inicial queda en Cancelar. E04 muestra el estado por comprobar antes del detalle y ofrece una lectura manual. Un pendiente ya consultado admite reintento explícito con el mismo cuerpo. R05 muestra fecha y confirmador. E09 explica la separación con una sola indicación. Se conservan `PanelOperativo`, `EstadoOperativo`, campos, paginadores, formateadores y cliente de sesión. `Operacion` conserva el uso de gastos.
- El POST existente recibe `operation_id` en el cuerpo. El cliente añade `cuenta_finanzas` como parámetro de concordancia, validado contra la sesión. La transacción bloquea cuenta, venta y recibo, revalida versión, flags y rol, aplica separación y persiste el resultado y la auditoría comercial. Las nuevas constancias añaden importe ya registrado, confirmador, instante persistido e identificador. Una repetición autorizada devuelve el resultado guardado. Las operaciones históricas conservan su respuesta original. En recuperación se lee el detalle exacto antes de presentar el resultado con la autoría oficial. TanStack Query invalida lecturas del actor tras comprobar la confirmación.
- La evidencia de recuperación usó Chrome real y la base 3364. Se detuvo una petición antes de llegar a Laravel y otra respuesta después de recibir 200 de Laravel. En el segundo caso se verificaron el confirmador y el instante mediante GET y un único registro de auditoría MySQL. Consultar estado y reiniciar mantuvieron la ausencia de POST repetido. Con API apagada y HTML disponible se volvió a verificar la lectura y la necesidad de acción explícita.
- Las sumas de la venta de control se contrastaron en este orden, vendido, registrado, confirmado, por verificar, saldo y máximo. Inicial `500000 / 200000 / 120000 / 80000 / 380000 / 300000`. Después de 80.000 `500000 / 200000 / 200000 / 0 / 300000 / 300000`. Último abono pendiente `500000 / 500000 / 200000 / 300000 / 300000 / 0`. Saldada `500000 / 500000 / 500000 / 0 / 0 / 0`. El saldo del panel bajó 300.000 COP al confirmar el último recibo. Se cotejaron UI, MySQL, API en F/A/V y filas del informe vigente.
- PHPUnit de MySQL aislado, 22 pruebas y 1.171 aserciones, incluidas confirmación, idempotencia y carrera. La carrera bloqueó la venta hasta que llegaron dos procesos independientes, con 200 y 409 y un solo confirmador. Node focalizado de Vendedor y Excel, 13 pruebas. Pint, ESLint, TypeScript, build Vite y verificación de Git. Se aplicó el esquema existente a QA 3364, sin migraciones nuevas.
- Hallazgos iniciales. El primer Typecheck detectó que agregar detalle al componente compartido hacía obligatoria la propiedad para Administración. Se hizo opcional. Pint detectó formato en las pruebas nuevas y se corrigió. Al medir un diálogo durante su animación se observó un tamaño transitorio inferior a 44 px. Pasada la animación, el defecto real a 320 px y texto 200 % era la etiqueta sin envoltura. Se ajustaron los controles y se repitió la matriz. Un contador del guion incluyó el POST de prueba CSRF y un clic de selección precedió a la espera del filtro. Los guiones se separaron por escenario y se repitieron con referencias distintas.
- Entorno de titular en [5265](http://127.0.0.1:5265/comercial/finanzas), PHP 8065 y base revisada de F1 en 3361. Compilación F2 en D, servicio de origen aislado y cookie propia. Schema `masterexpress_control_test`, 26 migraciones, 0 pendientes, mismas flags de F1. La cuenta de primer ingreso sigue intacta. La referencia A 000184 y la venta de 500.000 conservan los valores iniciales. El acceso utiliza DPAPI de F1 y la guía local `qa.local/fin-f2/REVISION.md`.

#### Matriz F2-01 a F2-30

| Caso y FN | Resultado de la comprobación | Evidencia y alcance |
| --- | --- | --- |
| F2-01 · FN08/12 | PASS | Detalle exacto de 000184 y control de UUID con 26 recibos en pruebas focalizadas |
| F2-02 · FN14/26 | PASS | Cancelar y Escape, cero POST, foco restaurado |
| F2-03 · FN14 | PASS | Cotejo con cancelación y lectura pendiente, sin escritura |
| F2-04 · FN12 | PASS | Confirmación en React, servidor con 200 y una sola escritura |
| F2-05 · FN12 | PASS | Confirmador e instante en constancia y detalle cotejados con MySQL |
| F2-06 · FN13 | PASS | Sin acción en E09 y 403 real de la cuenta registradora |
| F2-07 · FN13 | PASS | Leo Río abre Vendedor, cambia a Finanzas y conserva la restricción |
| F2-08 · FN13 | PASS | Importe, actor, fecha y cuenta en cuerpo rechazados, cuenta de sesión ajena 403 |
| F2-09 · FN08/13 | PASS | Otro UUID de venta devuelve 404 para el recibo |
| F2-10 · FN14 | PASS | Doble activación en el mismo ciclo, se emitió un solo POST. Interacción física simultánea pendiente |
| F2-11 · FN15/25 | PASS | Dos pestañas del mismo usuario envían una vez cada una y ven el mismo resultado oficial |
| F2-12 · FN15 | PASS | Dos procesos, 200 y 409, una auditoría MySQL. En Chrome el perdedor vio a Eva Luz como autora real |
| F2-13 · FN15 | PASS | Repetición con mismo UUID, mismo actor y ruta devuelve el JSON guardado |
| F2-14 · FN15 | PASS | Reusar UUID con otro recibo da 409 y conserva el movimiento |
| F2-15 · FN16 | PASS | Interrupción controlada antes de enviar al servidor, GET real aún pendiente |
| F2-16 · FN16 | PASS | Corte en respuesta 200 real, GET posterior confirmado y única auditoría MySQL |
| F2-17 · FN16 | PASS | Lectura manual tras el corte con y sin commit. Solo el pendiente reenvía con el mismo UUID mediante gesto explícito |
| F2-18 · FN16/24 | PASS | Recarga y nueva sesión de Chrome localizan por referencia sin POST de recuperación |
| F2-19 · FN16/25 | PASS | Suspensión por Administración entre envío interrumpido y recuperación. Se retiró la ficha, sin escritura |
| F2-20 · FN25 | PASS | Respuesta 200 retenida tras el commit. Salida en segunda pestaña e ingreso de otra cuenta, sin constancia cruzada |
| F2-21 · FN25 | PASS | Retiro de cookies durante el detalle, página de ingreso y datos retirados. Prueba controlada de pérdida efectiva de sesión |
| F2-22 · FN25 | PASS | 419 real sin CSRF y flujo vigente vuelve a solicitar la protección |
| F2-23 · FN24 | PASS | Chrome emuló falta de red en la ficha y recuperó sesión y datos sin POST automático |
| F2-24 · FN24 | PASS | PHP QA detenido y HTML 200. Recuperación posterior de intención y reintento manual idéntico |
| F2-25 · FN24/31 | PASS F2 | IndexedDB vacío, sin intención en almacenamiento web y caché pública del Worker. Actualización integral de PWA corresponde a la fase prevista |
| F2-26 · FN10/29 | PASS | Consistencia del panel y lectura por otra sesión sin recarga. La sesión observadora revalidó la cartera en 19,6 s |
| F2-27 · FN10/12 | PASS | Registro real de 300.000 por Vendedor y confirmación en Finanzas hasta saldo y máximo cero. Lectura de ambos roles y Administración |
| F2-28 · FN26 | PASS | Regreso conserva búsqueda y pestaña, estado revalidado. Reutiliza restauración de página de F1 |
| F2-29 · FN27/28/32 | PASS técnico | Chrome a 320, 390, 820, 1.024 y 1.440 px con texto al 100 % y 200 %, Claro, Oscuro y Sistema. Diálogo inspeccionado, teclado, foco, Escape y reflujo. Texto mínimo medido 5,28:1. Cadena larga e importe de longitud extrema simulados sobre una ficha real. Lectores físicos y aceptación estética pendientes |
| F2-30 · FN24/25/30/32 | PASS focalizado | Regresiones MySQL de Finanzas, Vendedor, histórico, multipaquete, gastos y Node de Excel/PWA. Sesiones reales de tres roles. Gasto, informes especializados y el recorrido integral de F3/F4 conservan sus propios criterios |

**Dictámenes.** GO técnico para confirmación, concurrencia, exactitud monetaria, recuperación y seguridad en el alcance probado. GO de fidelidad técnica para las referencias ejercitadas. Aceptación humana y dispositivos físicos pendientes. Preparación para F3 acreditada sobre contratos vigentes. Preparación para revisión humana con la guía local.

En QA, el servidor estático de pruebas se detuvo al solicitar archivos durante el reemplazo del build. Reinició con el build estable antes de repetir F2-26. La política de ejecución bloqueó la eliminación recursiva de los perfiles temporales de Chrome delimitados en `qa.local/fin-f2`. Permanecen fuera de Git. Se preservaron la evidencia, las bases, los scripts y los almacenes DPAPI.

### Entrega de ME-FIN-F3

**14 de diciembre de 2026.** Base local y remota `0ff22aacdfa3cebebaf64a75f1fb81fa607ee1aa` en `feat/finanzas-base`, árbol limpio. F3 cubre G01–G04, C01–C02, I01–I02 y E04/E05/E11 sobre los contratos vigentes. No hay migraciones, tablas, dependencias, destinos de menú ni historial individual de pagados. Siguen abiertas las preguntas 25, 26, 27, 29, 30 y 31.

#### Recorrido y responsabilidades

- **G01.** `GastosPendientes` reutiliza `Tabla`, `Paginas`, `useRestaurar`, `EstadoOperativo` y `useConsultaFinanciera`. La página vive en la URL (`page`), el regreso restaura página y foco, y si el último registro deja la página se retrocede a la última válida. Se distinguen consulta en curso, lista, vacío acreditado, Gastos no disponible y fallo con reintento. El gasto propio muestra «Debe registrarlo otra persona», sin acción.
- **G02–G04.** `PagoGasto` lee el gasto exacto con `GET /gastos/pendientes?gasto={uuid}` y conserva la revisión cotejada oculta. Captura fecha efectiva (hoy de Bogotá por defecto y como máximo), medio y referencia opcionales, con validación local y errores asociados al campo. Un único `ConfirmacionAccion` con foco inicial en Cancelar muestra importe completo, concepto, fecha, medio y referencia, e indica que registra un pago ya realizado y no transfiere dinero. Si el valor pagado difiere, la vista pide no registrarlo y consultar a Administración. G04 presenta la constancia del servidor: importe, fecha de pago, medio, referencia, confirmador con cuenta, instante de confirmación e identificador corto del gasto, sin prometer consulta posterior.
- **Intención.** `usePagoGasto` y la base común `useIntencionesFinancieras` (también usada ahora por recaudos) fijan cuenta, gasto, UUID y cuerpo normalizado antes del primer envío, bloquean de forma síncrona y descartan todo al cambiar o perder la identidad. Una intención que ya salió del navegador solo admite lectura o el mismo envío. Antes de mostrar una constancia se revalida la sesión.
- **Resultados.** 409 o 404 con el mismo identificador prueban que esa intención no escribió. Se relee el gasto: con otra revisión aparece E05 con importe nuevo y anterior, campos conservados y bloqueados hasta «Revisar gasto», y la siguiente intención usa otro UUID. Si ya no figura, E11 indica que pudo registrarse en otra sesión o anularse en Administración. Red, 5xx, 419 y respuestas perdidas leen el gasto. Si sigue pendiente con la misma revisión se ofrece «Intentar nuevamente» con el mismo cuerpo. Si ya no figura y la intención sigue en memoria, «Recuperar constancia» repite la misma intención, que solo devuelve el resultado propio porque el gasto ya no admite otro pago. 422 y 403 sin envío previo dejan el formulario editable con «El pago no se registró». Una recarga descarta la intención y G01 avisa que, si el gasto ya no figura, Administración debe verificarlo.
- **C01–C02.** `Conciliacion` sigue la composición aprobada: fecha de corte y hora en el encabezado, exportación principal, desde, hasta y corte, ID de institución, evento y ceremonia, «Mostrar solo cartera», resultado de caja con recaudo por confirmación y gastos por fecha de pago, ventas y abonos, cartera al corte con su criterio y gastos por fecha del gasto. La caja negativa conserva el signo y lo explica. Los filtros se guardan en la entrada de Finanzas y vuelven al regresar. Filtros inválidos retiran las cifras. Administración usa el mismo componente con encabezado de sección.
- **Exportaciones.** Conciliación vuelve a consultar el corte, comprueba que filtros y corte de la respuesta coincidan, revalida la sesión y el contexto antes de generar el archivo y actualiza la pantalla con esa misma respuesta. `corte-financiero.js` define etiquetas, criterios y el libro de corte o solo cartera. I01 aplica solo fechas de venta, avisa cuando la lista tenía filtros de vendedor, cuenta o estado, muestra seis cifras con `ImportesVenta` y deja que Laravel decida el máximo. Un 422 tardío reemplaza la descarga por I02 y revalida la vista previa. Las hojas Resumen usan nombres legibles y la columna de registro de venta declara UTC.

#### Contratos y servidor

| Contrato | Cambio de F3 | Compatibilidad |
| --- | --- | --- |
| `GET /api/comercial/gastos/pendientes` | Cada fila añade `propio` booleano. Parámetro opcional `gasto` UUID, incompatible con `page`, con el mismo predicado y concesión | Sin responsable, programación ni pagados. Vacío solo significa que no figura entre los pendientes |
| `POST /api/comercial/gastos/{gasto}/pago` | Rechaza con 422 (`cuerpo`) cualquier campo distinto de `operation_id`, `revision`, `fecha_pago`, `medio` y `referencia`. La constancia nueva añade `concepto`, `categoria`, `confirmador` y `operation_id`, e instante sin fracciones igual al persistido | Validaciones, huella, separación, bloqueo y respuestas históricas sin cambio |
| `VerificarSolicitudComercial` | El POST de pago exige el token CSRF de la sesión aunque provenga del mismo origen, igual que ventas | Sin token responde 419. Los clientes autorizados ya lo enviaban |
| `GET /conciliacion`, `/ventas/informe`, `/panel-finanzas` | Sin cambio de contrato | Probados con los escenarios de esta entrega |

#### Matriz F3-01 a F3-72

L = respuestas controladas en React, B = Laravel y MySQL aislado, I = Chrome real contra Laravel y MySQL, V = inspección visual. Base transaccional limpia 3369, base de integración y multiproceso 3366, revisión 3367.

| Caso · FN | Resultado | Evidencia y alcance |
| --- | --- | --- |
| F3-01 · FN17 | PASS I | 25 de 32 pendientes, columnas G01 y acción por fila |
| F3-02 · FN26 | PASS I | Página 2 en URL, detalle y regreso con página y foco |
| F3-03 · FN06 | PASS L B | Vacío acreditado, 503 y respuesta incompleta sin «Sin gastos pendientes». Reintentar recupera la lectura real |
| F3-04 · FN06 | PASS L B | `disponible:false` en Laravel y aviso sin acciones en React. Panel sin Gastos REUSED de F1 |
| F3-05 · FN17 | PASS I | Dato fijo, tres campos, revisión oculta, sin UUID visible |
| F3-06 · FN14/26 | PASS I | Escape y Cancelar sin POST, valores conservados y foco devuelto |
| F3-07 · FN17 | PASS I B | Constancia oficial. MySQL con una fila de pago, una auditoría y revisión 2 |
| F3-08 · FN17 | PASS I B | Medio vacío como `null` en cuerpo, respuesta y MySQL |
| F3-09 · FN17/23 | PASS I B | Referencia `0000217` igual en UI, API y MySQL |
| F3-10 · FN18 | PASS I B | Fecha vacía e inválida rechazadas con foco y mensaje asociado |
| F3-11 · FN18 | PASS I B | 22:30 de Bogotá con fecha UTC siguiente: 422. El selector limita a hoy de Bogotá |
| F3-12 · FN18 | PASS I B | 51 y 121 caracteres rechazados. 50 y 120 aceptados |
| F3-13 · FN13/18 | PASS I B | Importe, confirmador, actor, estado, responsable y cuenta en el cuerpo: 422 sin escritura |
| F3-14 · FN13 | PASS I B | Responsable con Administración y Finanzas sin acción, 403 directo y repetido |
| F3-15 · FN13 | PASS I B | Vendedor y Finanzas paga un gasto ajeno en el panel Finanzas |
| F3-16 · FN02/04 | PASS I B | Vendedor, Administración y otros roles sin bandeja ni pago |
| F3-17 · FN18 | PASS I B | Edición administrativa durante el cotejo: 409, E05, nueva intención con revisión siguiente |
| F3-18 · FN18 | PASS I B | Anulación durante el recorrido: 409 y E11 sin acción ni fila |
| F3-19 · FN19 | PASS I B | Pagado por otra cuenta: E11, una fila y auditoría ajenas |
| F3-20 · FN17 | PASS B | Administración recibe 409 al editar o anular un pagado. Importe y estado intactos |
| F3-21 · FN14 | PASS I | Doble clic y Enter en el diálogo: un POST |
| F3-22 · FN25 | PASS I | Dos pestañas: una constancia y E11 en la otra |
| F3-23 · FN19 | PASS B | Dos procesos llegan al bloqueo antes de liberarlo: 200 y 409, un pago, auditoría del ganador, revisión 2 |
| F3-24 · FN19 | PASS B I | Repetición idéntica devuelve el JSON guardado, sin otra fila |
| F3-25 · FN19 | PASS B | Mismo UUID con otra fecha o sobre pagado: 409 |
| F3-26 · FN16/19 | PASS I | Falla de CSRF previa: cero POST y campos editables. Corte durante el envío: reintento explícito idéntico |
| F3-27 · FN19 | PASS I | Laravel respondió 200 y se cortó la respuesta. MySQL con un pago, una auditoría y revisión 2. Sin POST automático. «Recuperar constancia» repitió el mismo UUID |
| F3-28 · FN19 | PASS I | Desaparición sin respuesta presentada como resultado por comprobar |
| F3-29 · FN19 | PASS I | Recarga: intención descartada, sin POST y aviso E11. Consulta individual tras reinicio sujeta a 30 |
| F3-30 · FN25 | PASS I | Suspensión entre la respuesta perdida y la recuperación: vista retirada y cero POST |
| F3-31 · FN25 | PASS I | 200 retenido mientras otra pestaña cambia de cuenta: la aplicación canceló la solicitud y no mostró constancia |
| F3-32 · FN25 | FAIL inicial, PASS B I | El POST sin token del mismo origen respondía 200. Tras la corrección, 419 real y reintento con protección renovada. Mutación sin la corrección: 422 |
| F3-33 · FN24 | PASS I | Sin red se retira la operación y al volver se conserva la entrada sin reenviar. Corte con el servicio caído y HTML disponible: sin cifras anteriores ni exportación |
| F3-34 · FN24 | PASS I | Sin IndexedDB, UUID, cuerpos ni importes en almacenamiento web |
| F3-35 · FN10 | PASS B | Pagar un gasto no cambia las seis cifras de la venta de control ni recibos, cartera o actividad del panel |
| F3-36 · FN20 | PASS B | 23:59:59 y 00:00:00 de Bogotá en ventas, abonos y confirmaciones |
| F3-37 y F3-38 · FN20 | PASS B | Desfase del 12 al 13 con los valores del escenario 2 y caja 40.000 |
| F3-39 · FN20 | PASS B I | Pago retroactivo con nueva consulta histórica y caja del día de hoy sin cambio |
| F3-40 · FN20 | PASS B | Anulado después del corte vigente al día 12 y anulado al 13 |
| F3-41 · FN20 | PASS B I | -55.000 en API, UI, SQL y Excel con signo |
| F3-42 · FN20 | PASS B | Día sin ventas con cartera anterior de 180.000 |
| F3-43 y F3-44 · FN21 | PASS B | Rango abierto con corte hoy. Corte futuro, desde futuro, invertidas, fecha inválida e ID no positivo: 422 |
| F3-45 y F3-46 · FN21 | PASS B | Institución, evento, ceremonia, combinaciones compatibles e incompatibles. Gasto de evento sin reparto. Venta con dos líneas y dos abonos sin duplicar |
| F3-47 · FN05/20 | PASS I B | Caja y recaudo de hoy iguales en Panel, Conciliación, API y SQL independiente |
| F3-48 · FN21/23 | PASS I | Solo cartera conserva rango y valor |
| F3-49 · FN22 | PASS I | Fechas aplicadas, aviso de filtros no incluidos y seis cifras |
| F3-50 · FN22 | PASS B I | 1.000 ventas: archivo de 1.000 filas con totales de la misma consulta |
| F3-51 · FN22 | PASS B I | 1.001 ventas: explicación en lugar de descarga |
| F3-52 · FN22 | PASS I | Vista previa de 1.000 y alta posterior: 422 real, sin archivo y filtros conservados |
| F3-53 · FN23 | PASS I | Excel real de corte frente a API y SQL |
| F3-54 · FN23 | PASS I L | Excel de solo cartera con una fila y su criterio |
| F3-55 y F3-56 · FN23 | PASS L | `=`, `+`, `-`, `@`, tabulación y retorno neutralizados. Negativos numéricos, más de 15 dígitos como texto exacto, ceros iniciales |
| F3-57 · FN23 | PASS I | Pago retroactivo posterior a la vista previa presente en el archivo y en pantalla |
| F3-58 · FN25 | PASS I | Exportación de corte retenida y cambio de cuenta: sin archivo. La variante del informe comparte la verificación, NOT TESTED por separado |
| F3-59 · FN24 | PASS I | Sin conexión no hay exportación y al volver no descarga sola |
| F3-60 · FN04/22 | PASS B I | Vendedor 403 en corte, informe y bandeja. Administración consulta el corte y no la bandeja |
| F3-61 a F3-63 · FN27 | PASS V | G01–G04, E05, E11, C01, C02, I01 e I02 contrastados con el visor. Desviaciones abajo |
| F3-64 · FN27 | PASS V I | 7 vistas, 320, 390, 820, 1.024 y 1.440, Claro, Oscuro y texto 200 %. Cambio en vivo de Sistema. Sin desborde, controles bajo 44 ni fechas sin calendario |
| F3-65 · FN28 | PASS I | Orden de Tab y Shift+Tab, foco visible, Enter, trampa y Escape. Contraste mínimo 9,22:1 en G02. Lector y equipos físicos NOT TESTED |
| F3-66 · FN26 | PASS I | Regreso desde Panel y desde el informe con filtros y modo |
| F3-67 · FN29 | PASS B | Consultas constantes con 1 y 26 gastos: bandeja 4, corte 18, panel 10. Tiempos locales sin valor productivo |
| F3-68 · FN12–16 | PASS I B | Recaudos tras la base común: Cancelar, respuesta perdida, consulta y seis cifras |
| F3-69 · FN04/30 | PASS I B | Reportes de Administración, gastos, sesión, identidad y Vendedor |
| F3-70 · FN30 | PASS I | Administración crea, Vendedor abona, Finanzas confirma, paga, concilia y exporta en la misma base |
| F3-71 · FN25 | PASS I | Reutilizar el mismo botón al pasar de «Revisar gasto» a «Revisar pago» enviaba el formulario y perdía el foco. Corregido con elementos separados |
| F3-72 · FN25 | PASS I | La constancia se muestra solo tras revalidar la sesión |

**Desviaciones visuales.** La acción del diálogo dice «Registrar pago» en lugar de «Confirmar pago» para no sugerir una transferencia. El título conserva «Confirmar pago». El encabezado compartido permite pasar el icono arriba si el título no dispone de 10 rem. A 320 px con texto al 200 % una palabra larga del título aún puede dividirse.

**Dictámenes.** GO técnico de gastos, pagos seguros, conciliación, cartera e informes en el alcance probado. GO de integridad y seguridad tras corregir F3-32. GO de fidelidad técnica a las referencias. Aceptación humana, aprobación estética y dispositivos físicos pendientes. PR, merge y producción sin autorización.

### Entrega de ME-FIN-F4

**14 de diciembre de 2026.** Inicio `4adee6d`, código de interfaz `6f4d79e`. El detalle, la checklist y los dictámenes están en [ME-CLOSE-FIN](../historial/ME-CLOSE-FIN.md).

F4 no agregó destinos, migraciones ni permisos. Encontró dos defectos y los corrigió. «Recuperar constancia» repetía el POST y ahora lo dice: repetir el mismo registro completa el pago si no había llegado, o devuelve la misma constancia, sin crear otro. `npm run lint` fallaba en artefactos de `qa.local` y ahora los ignora sin sacar el código versionado del lint.

Se volvió a probar, sobre el candidato, el cambio de cuenta durante la exportación del informe y del corte, el circuito Vendedor–Finanzas–Administración y la actualización del Service Worker de la versión 4 a la 5. El borrador de Vendedor permaneció y la caché nueva solo tiene recursos públicos. La venta de revisión sigue en 500.000 / 200.000 / 120.000 / 80.000 / 380.000 / 300.000. FN32, los equipos físicos y la producción siguen pendientes.

#### Borrador del PR hacia develop

Título: `feat(finanzas): integra recaudos, gastos, conciliación e informes`

Resumen. Finanzas consulta recibos, ventas y gastos, confirma recaudos de otra persona, registra el pago efectivo de gastos ya creados y explica la caja y la cartera del período. No vende, no crea gastos y no transfiere dinero.

- Panel, recaudos, ventas, gastos y conciliación en `/comercial/finanzas`, con el informe dentro de Ventas y cartera.
- Confirmación y pago con intención en memoria, separación de responsables, CSRF de la sesión, constancia oficial y recuperación sin presentar un resultado que no se pudo comprobar.
- Corte por fecha civil o instante según el concepto, cartera acumulada, caja con signo y archivos reconsultados. El informe de ventas se detiene en 1.000 filas sin generar un archivo parcial.
- Sin migraciones ni dependencias nuevas. Las preguntas 25–27 y 29–31 siguen abiertas. La pregunta 30 mantiene el cotejo con Administración después de reiniciar.

Pruebas. PHPUnit de MySQL, carreras en procesos independientes, Chrome contra Laravel, Excel abierto y comparado con API y SQL, lint, typecheck y build. La aceptación humana, la estética, Android, iOS y el lector físico no están hechos. No autoriza producción ni merge.

### Entrega de ME-FIN-05

La auditoría del propietario, el folio interno, la bienvenida, la ayuda y el estado de cada observación están en [ME-FIN-05](../historial/ME-FIN-05.md). El borrador de PR de F4 no incluye la migración del folio y no debe usarse tal cual. Esta fase no abre el PR.

### Entrega de ME-FIN-FINAL

Finanzas consulta sus propias constancias en Gastos, pestaña «Mis pagos registrados», con `GET /api/comercial/gastos/propios`. La consulta es de solo lectura, exige rol Finanzas activo y solo devuelve pagos cuyo `confirmado_por` es la cuenta de la sesión. No hay segundo historial ni exportación de pagos.

Conciliación sustituye los campos numéricos por tres selectores opcionales: institución, evento y ceremonia. El evento no tiene nombre propio; se muestra con fecha, lugar e institución. Laravel sigue filtrando por los mismos identificadores y no cambia el cálculo de caja, cartera, recaudo ni gastos. La proyección `GET /api/comercial/conciliacion/ambitos` solo incluye registros que ya participan en una venta o un gasto.

La congelación de encabezados de Excel queda como limitación aceptada de V1. No se agregan referencias bancarias obligatorias ni solicitudes de gasto urgente. Las preguntas 25, 27, 29, 30 y 32 siguen abiertas.