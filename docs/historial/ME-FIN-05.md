# ME-FIN-05 — Auditoría del propietario

Documento canónico de la intervención sobre `feat/finanzas-base` después de ME-FIN-F4. La aceptación humana no está concedida. No se abrió PR, no hubo merge y no se desplegó.

## Estado inicial

| Referencia | SHA | Resultado |
| --- | --- | --- |
| ME-FIN-F4 | `37078a6` | Coincide con HEAD al iniciar y con `origin/feat/finanzas-base` |
| Código de interfaz de F4 | `6f4d79e` | El bundle servido antes de esta fase |
| develop de referencia | `041a982` | No se modificó |
| Rama | `feat/finanzas-base` | Sin divergencia al iniciar. Sin worktree adicional |

La migración `2026_12_16_000023` se aplicó con usuario administrativo de MySQL en las bases aisladas 3369, 3367 y 3366. No se usó `migrate:fresh`. La cuenta `f3-titular@example.invalid` sigue con cambio de contraseña pendiente.

## Por qué las reglas anteriores no bastaron

F0 a F4 exigían referencias legibles, pesos con `$` y composición sencilla, pero la comprobación quedaba en el informe final. No había una prueba que fallara si la pantalla decía COP o si la venta se identificaba con un UUID abreviado. ME-REG-OWNER-01 pide evidencia por regla. `tests/moneda-visible.mjs` y `tests/finanzas-excel.mjs` cubren las etiquetas y el archivo.

## Decisiones

| Tipo | Decisión |
| --- | --- |
| Petición del propietario | Bienvenida, ayuda, menos protagonismo de Actualizar, folio humano, recaudos en tres pestañas, cuatro cifras en Finanzas, conciliación reordenada y Excel con el período en el nombre |
| Mejora técnica | Folio aditivo, `guias_rol`, formato numérico `$` donde SheetJS lo escribe, foco de la guía al cerrarla |
| Propuesta no construida | Selectores por nombre, congelar filas de Excel, consulta de constancias propias, solicitud de gasto urgente |
| Comercial pendiente | Preguntas 11, 16, 25–27, 29–32. Ninguna se cerró |

## Folio

`ventas.folio` es un entero único, nullable para inserciones de prueba anteriores. La venta nueva lo reserva dentro de la transacción existente, con `secuencias.nombre = venta`. El reintento de la misma `operation_id` no asigna otro. El visible es `V-` y seis dígitos. El UUID, la serie del recibo y la referencia física siguen iguales. No es talonario ni referencia bancaria. En la revisión, la venta de control es `V-000003`: vendido 500.000, registrado 200.000, confirmado 120.000, por verificar 80.000, saldo 380.000. El máximo registrable, 300.000, permanece en Vendedor y en el informe detallado.

`down()` elimina `guias_rol`, `secuencias` y la columna. No reescribe folios ya citados fuera de la base. No se ejecutó el rollback sobre la revisión.

## Reglas

Quedan en [STANDARDS](../engineering/STANDARDS.md#dónde-vive-cada-regla): ONBOARDING-01, HELP-01, AUTOUPDATE-01, REFERENCE-01, DATA-01, CURRENCY-01, EXPORT-02, FINANCE-02, DRILLDOWN-01 y OWNER-01. La referencia visual no aprobada está en [finanzas-05.html](../product/finanzas-05.html).

## Matriz

Estados: PASS, FAIL, BLOCKED, NOT TESTED, REUSED. La evidencia de navegador es Chrome de escritorio contra `http://127.0.0.1:5267`, bundle `index-Bbj8hbdT.js`, el 16 de diciembre de 2026.

| ID | Observación | Resultado | Evidencia |
| --- | --- | --- | --- |
| FIN05-A01 | Bienvenida con el nombre real, después del cambio de contraseña temporal, una vez por cuenta y rol | PASS | `FolioYGuiaTest`. Nilo Prueba la vio al entrar a Finanzas y no volvió al recargar. Ana Sol, cuenta anterior, no la recibió |
| FIN05-A02 | Persistencia entre dispositivos, no solo en el navegador | PASS | `guias_rol` y `guias_vistas` en la sesión. Si falta la tabla, la sesión trata los roles como vistos |
| FIN05-A03 | Cerrar o comenzar, teclado y foco | PASS | Comenzar y Escape. Al cerrar desde Mi perfil el foco vuelve a `guia-finanzas` |
| FIN05-A04 | Reabrirla en Mi perfil como Guía de mi rol | PASS | Ana Sol y el diálogo «Hola, Ana Sol» |
| FIN05-A05 | No crear paneles de roles inexistentes | PASS | Las guías cubren los seis destinos ya operativos |
| FIN05-A06 | Ayuda con interrogación, clic, Enter o Espacio y Escape | PASS | Botón de 44 px en el panel. El texto se abrió y Escape lo cerró. El puntero no es el único camino |
| FIN05-A07 | Ayuda en módulos operativos y portales | PASS | Encabezados de Finanzas, Vendedor, Administración, Graduando e Institución |
| FIN05-A08 | Quitar el protagonismo de Actualizar | PASS | El panel vigente no muestra Actualizar. Reintentar queda en el fallo. La consulta visible usa 20 s, foco y reconexión. No es tiempo real |
| FIN05-A09 | No mostrar lo desconocido como cero actual | REUSED | ME-REG-CERO-01. Hoy, 16 de diciembre, vendido y recaudo confirmado son `$ 0` porque no hay ventas de ese día; la hora de la consulta está visible |
| FIN05-A10 | Quitar COP y «Pesos colombianos» de lo visible y de las exportaciones | PASS | `tests/moneda-visible.mjs`. Los contratos `_cop` se conservan |
| FIN05-B01 | Referencia humana, estable y buscable | PASS | `V-000003` en lista, ficha y recibo. `FolioYGuiaTest`: el reintento no cambia el folio |
| FIN05-B02 | No sustituir UUID, operación ni autoría | PASS | La migración solo agrega columna y secuencia. Las relaciones no cambian |
| FIN05-B03 | Distinguir folio, recibo, referencia bancaria e identificador técnico | PASS | Recibo `A · 000184` y venta `V-000003`. No se inventó referencia bancaria. El informe conserva el UUID en «Identificador técnico» |
| FIN05-B04 | Un módulo de recaudos con tres pestañas y los mismos recibos | PASS | Historial muestra confirmados y por verificar. No hay otra tabla |
| FIN05-B05 | Paginación, búsqueda, filtros y regreso | REUSED | El contrato de página y `useRestaurar` no se reemplazó. La revisión tiene 6 recibos en una página |
| FIN05-B06 | Vendedor en el listado, sin datos de portal | PASS | Historial muestra Leo Río o Inés Paz, sin documento, teléfono ni correo |
| FIN05-B07 | Ficha en dos bloques y paquetes dentro de la venta | PASS | Recibo `A · 000184`: datos del recaudo y venta `V-000003` con paquetes |
| FIN05-B08 | No decir «Confirmado por: Pendiente» | PASS | El recibo por verificar no muestra confirmador |
| FIN05-B09 | No confundir vendedor, quien registró y quien confirmó | PASS | Etiquetas distintas. En el ejemplo, quien registró y el vendedor coinciden y siguen en campos separados |
| FIN05-B10 | Confirmación de F2 intacta | REUSED | No se cambió la autorización, el CSRF, la idempotencia ni la concurrencia del recaudo. No se confirmó un importe en esta pasada |
| FIN05-B11 | Listado de ventas legible | PASS | Folio, paquetes, vendedor, vendido, por verificar y saldo. El encabezado ya no mezcla UUID |
| FIN05-B12 | Cuatro cifras en Finanzas y seis conceptos distintos | PASS | Ficha `V-000003` sin «Máximo para otro abono». El máximo sigue en `ImportesVenta` completo y en el Excel detallado |
| FIN05-B13 | Autoría de un vendedor retirado o suspendido | REUSED | La venta sigue unida a `vendedor_id`. No se reescribió la autoría |
| FIN05-B14 | Informe sin atribuirle filtros que no aplica | PASS | El aviso dice que el archivo solo usa las fechas de venta |
| FIN05-B15 | Separación de gastos y etiquetas de la constancia | PASS | Código de constancia: Valor, Pago registrado por, Fecha de registro del pago. Finanzas no crea gastos |
| FIN05-B16 | Reintento honesto y pregunta 30 | REUSED | El texto de F4 se conservó. La consulta de constancias propias queda como prioridad, sin habilitarse |
| FIN05-C01 | Conciliación en filtros, indicadores, desglose, cartera y gastos | PASS | Chrome, corte al 16 de diciembre: vendido `$ 1.240.000`, recaudo `$ 190.000`, pagados `$ 200.000`, caja `-$ 10.000`, cartera `$ 1.050.000` |
| FIN05-C02 | La caja no es utilidad ni saldo bancario | PASS | Texto bajo el negativo y en la ayuda |
| FIN05-C03 | Solo cartera cuando la tarea es distinta | PASS | La casilla se conservó |
| FIN05-C04 | Selectores por nombre de institución, evento y ceremonia | BLOCKED | No hay un catálogo autorizado para Finanzas. Siguen los ID. No se usó una ruta de Administración |
| FIN05-C05 | Desglose con el mismo valor y sin registros ficticios | PASS | Valor vendido abre el período y el criterio, y enlaza ventas solo sin filtro de ámbito. Gastos pagados no abre el historial administrativo |
| FIN05-C06 | Medianoche, retroactivo, anulación y rangos inválidos | REUSED | `ConciliacionFinanzasTest` no cambió de criterio. No se repitió cada borde en Chrome en esta pasada |
| FIN05-C07 | Excel con encabezados, anchos, autofiltro, `$` y período en el nombre | PASS | `tests/finanzas-excel.mjs` y el XML de `reporte_conciliacion_14_diciembre_2026.xlsx`: `autoFilter`, anchos y `formatCode="$#,##0;($#,##0)"` |
| FIN05-C08 | Congelar encabezados, ajustar texto y color de marca | BLOCKED | SheetJS 0.18.5 no escribe panel congelado ni ajuste de texto. No se agregó dependencia ni se simuló el formato |
| FIN05-C09 | Límite de 1.000 y rechazo sin archivo parcial | REUSED | El contrato del informe no se amplió |
| FIN05-D01 | Alta de Finanzas desde Administración, contraseña manual e identificador sin buzón | PASS | Cuenta nueva Nilo Prueba, `f3-fin05@example.invalid`, rol Finanzas, cambio pendiente. El titular no se usó |
| FIN05-D02 | Contraseña generada por el sistema | NOT TESTED | El formulario la ofrece marcada por defecto. La cuenta de esta pasada usó contraseña manual |
| FIN05-D03 | Primer ingreso, cambio sin repetir datos y bienvenida | PASS | La pantalla solo pidió la contraseña nueva. Después apareció «Hola, Nilo Prueba» y el panel |
| FIN05-D04 | Suspender, reactivar o sustituir el rol de la cuenta nueva | NOT TESTED | El código de suspensión no cambió. No se repitió en el navegador sobre Nilo |
| FIN05-D05 | Cuenta multirrol | REUSED | Isa Luna sigue como Vendedor y Finanzas. No se alteró en esta pasada |
| FIN05-D06 | Cifras de la venta de control en UI | PASS | `V-000003` coincide con 500.000 / 120.000 / 80.000 / 380.000 y dos paquetes históricos |
| FIN05-D07 | Concurrencia, CSRF y pérdida de respuesta | REUSED | Suites de F3 y F4. Esta fase no relajó validaciones. `SesionTest` incluye `guias_vistas` |
| FIN05-D08 | Anchos 320–1920, texto al 200 % y lector físico | NOT TESTED | Se revisó la conciliación en escritorio oscuro y el flujo en el ancho del navegador de la herramienta. No hay matriz de los nueve anchos ni lector físico |
| FIN05-D09 | Arranque en frío con el origen detenido y página en blanco | NOT TESTED | El Service Worker sigue en `masterexpress-publico-5`. No se repitió el corte del origen. F4 ya registró la página en blanco de la emulación por pestaña |
| FIN05-D10 | No cachear dinero ni escribir finanzas sin conexión | REUSED | No se agregó cola financiera. El SW solo precarga la pantalla pública y los iconos |
| FIN05-D11 | Reglas y preguntas sin contradicción | PASS | IDs 1–31 conservados. La 32 es la solicitud de gasto urgente, sin habilitarla |

## Pruebas ejecutadas

| Prueba | Resultado |
| --- | --- |
| Migración en 3369, 3367 y 3366 | PASS, 27 migraciones, 0 pendientes |
| `FolioYGuiaTest` | PASS, 2 pruebas |
| `SesionTest` y el filtro con operaciones, corte y pago | PASS en la repetición de `SesionTest`, 31 pruebas. La primera corrida falló dos JSON exactos por `guias_vistas`; se corrigió la expectativa, no la garantía |
| `tests/finanzas-excel.mjs` | PASS |
| `tests/excel-y-cola.mjs` | PASS |
| `tests/moneda-visible.mjs` | PASS |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm run build` | PASS. Bundle servido `index-Bbj8hbdT.js` |
| Pint | PASS |
| `git diff --check` | PASS |
| Chrome: panel, ayuda, ventas, recibo, conciliación, guía, alta y primer ingreso | PASS en los recorridos de la matriz |
| SQL independiente de toda la conciliación en esta pasada | NOT TESTED. Las cifras de `V-000003` se cotejaron con la ficha ya conocida |
| Android, iOS, lector físico | NOT TESTED |

## Entorno de revisión

`http://127.0.0.1:5267/comercial/finanzas`. API y MySQL de revisión en loopback. Esquema `masterexpress_control_test`. Las contraseñas siguen en el almacén local protegido; `acceso.ps1` las copia al portapapeles. No están en Git.

Cuentas que no se consumieron: `f3-titular@example.invalid` y `f3-primero@example.invalid`, ambas con cambio pendiente. La cuenta nueva `f3-fin05@example.invalid` ya hizo el primer ingreso. Su contraseña no se versionó; Administración puede restablecerla.

Recorrido sugerido, sin repetir el alta:

1. Entrar con Finanzas. El panel no debe pedir la guía otra vez si la cuenta es anterior.
2. Abrir Guía de mi rol en Mi perfil.
3. En Ventas, abrir `V-000003` y comprobar las cuatro cifras y los dos paquetes.
4. Abrir el recibo por verificar y no confirmarlo si se quiere conservar el pendiente.
5. En Conciliación, leer la caja negativa del 16 de diciembre como recaudo menos pagos, no como pérdida contable.
6. Exportar y comprobar el nombre `reporte_conciliacion_…` o `reporte_cartera_al_…`.

Consultar no consume los pendientes. Confirmar un recaudo o registrar un pago sí los consume.

## Límites

- Los ID de institución, evento y ceremonia siguen numéricos.
- El Excel no congela encabezados ni ajusta el texto.
- El historial de la revisión cabe en una página.
- La actividad de hoy puede ser cero o una caja negativa aunque las ventas sean del 14 de diciembre: los pagos efectivos de hoy entran en el día civil. No se movieron fechas históricas para adornar el panel.
- No hay conciliación bancaria, cierre contable, impuestos, comisiones ni facturación.

## Dictamen

ME-FIN-05A–D — OWNER AUDIT ADDRESSED / FINANCIAL INTEGRITY OF THE CONTROL SALE VERIFIED IN UI / CROSS-ROLE STANDARDS CONSOLIDATED / GO TÉCNICO CONDICIONADO / READY FOR INTEGRAL OWNER REVIEW.

Condiciones visibles: selectores por nombre y congelación de Excel bloqueados por contrato o biblioteca; arranque en frío, anchos completos, lector físico, contraseña generada y suspensión de la cuenta nueva sin repetir en esta pasada. La aceptación humana no se presume.

## ME-FIN-05E — Cierre de brechas

Parte de `5f94c57`. No reemplaza la matriz anterior: las filas de abajo acreditan o mantienen lo que A–D dejó abierto.

| ID | Hallazgo reproducido | Corrección | Prueba | Resultado |
| --- | --- | --- | --- | --- |
| E01 | El listado de ventas solo filtraba por nombre de vendedor. `FolioYGuiaTest` no buscaba | Filtro `folio` en Laravel, sobre la consulta autorizada, exacto. Acepta `V-000003` y `000003`. Un texto que no es folio responde 422 y no busca recibos, cuentas ni UUID | API en `FolioYGuiaTest` y Chrome en revisión: una fila, folio inexistente vacío, recibo `A-000184` rechazado, `V-000001` fuera de la página 1, combinación con estado, limpieza y regreso con foco. Otro vendedor obtiene 0 | PASS. Sustituye la parte de búsqueda de FIN05-B01 |
| E02 | `LPAD(folio, 6)` en MySQL recorta: 1000000 y 1000001 devolvían `100000` | `FolioVenta::sql` usa `GREATEST(6, CHAR_LENGTH)`. PHP y SQL coinciden. Los folios ya asignados no se renumeraron | 1, 999999, 1000000 y 1000001. `V-000003` igual en Finanzas, Vendedor, Administración y en el Excel del 14 de diciembre | PASS |
| E03 | La migración 000023 puede dejar una venta sin folio si hubo escritura concurrente, y la secuencia podía quedar por debajo del máximo | Migración posterior `000024`: numera solo los nulos, en orden `created_at, id`, y alinea la secuencia. `reservar()` toma el máximo de la tabla. No se reescribió 000023 | `FolioYGuiaTest` aplica 000024 sobre una venta anulada en folio y no toca la otra. `FolioConcurrenciaTest` en 3366, cuatro procesos reales: 3 ventas, 4 intenciones, folios consecutivos, un reintento y un 409 por contenido distinto. Rollback devuelve el número | PASS. No sustituye FIN05-D07 por una llamada secuencial |
| E04 | `BienvenidaRol` mutaba `identidad.guias_vistas` y guardaba sin la cuenta que abrió el diálogo | El POST exige `cuenta` igual al actor. El cierre usa `actualizarIdentidad()`. Si falla, no se declara persistida y el panel sigue disponible | Chrome, contextos separados: primer ingreso, Escape, foco, recarga, segundo contexto, móvil simulado, multirrol, POST repetido, red cortada y respuesta 409 al cambiar de cuenta con la solicitud retenida | PASS. Complementa FIN05-A01 y A02 |
| E05 | La ayuda no estaba en todos los destinos de Administración y un texto decía que Finanzas confirma sus propios recibos | `AyudaModulo` en cuentas, gastos, eventos, paquetes, reportes, resumen, asignaciones, instituciones, solicitudes, vinculación, graduandos y operaciones pendientes | Dos sesiones de Finanzas: la confirmación de una apareció en el panel de la otra a los 15,5 s y 18,8 s, sin recargar. Cadencia de 20 s, no tiempo real | PASS |
| E06 | `InformeGastos` se llamaba `gastos-AAAA-MM-DD` con la fecha de generación y no revalidaba la cuenta. `importeExcel` e `importeMoneda` se mezclaban | Nombre `reporte_gastos_…` según el período. Revalidación de cuenta antes del archivo. Conteos sin formato de dinero. Encabezado en negrita, ajuste de texto y anchos también en Resumen, con `xlsx-js-style` 1.2.0, que ya era dependencia | `tests/finanzas-excel.mjs` lee el XML: negrita, `wrapText`, autofiltro y ausencia de `<pane>`. El archivo real `reporte_ventas_14_diciembre_2026.xlsx` trae `V-000003` con 500000, 200000, 120000, 380000, 80000 y 300000 | PASS en lo que la biblioteca escribe. Congelar filas sigue BLOCKED: ni SheetJS 0.18 ni xlsx-js-style 1.2.0 escriben el panel |
| E07 | Selectores de institución, evento y ceremonia por nombre | `EventoPolicy` y `InstitucionesController` exigen administrador. No hay proyección segura dentro de las ventas que Finanzas ya consulta sin ampliar el catálogo | No se usó ruta administrativa ni se inventó un selector | BLOCKED. Se mantienen los ID. Complementa FIN05-C04 |
| E08 | FIN05-D06 solo comparaba con la ficha anterior. El historial cabía en una página | 26 ventas y recibos sintéticos del 16 de diciembre, sin modificar `V-000003` | UI, API, SQL y Excel coinciden: 500000 / 200000 / 120000 / 80000 / 380000 / 300000. Historial 1–25 de 32 y ventas 1–25 de 30 | PASS. Sustituye el límite de una sola página de FIN05-B05 |
| E09 | FIN05-D02 y D04 sin ejecutar | Alta desde Administración con contraseña generada de 45 caracteres. Ciclo suspender, revocar sesión, reactivar, retirar Finanzas y restituirlo. El historial de Eva Luz siguió atribuido mientras estuvo suspendida | Chrome en 5266, cuentas `f3-e05-*`, que no son el titular | PASS. Cierra D02 y D04 |
| E10 | FIN05-D08 sin matriz | 12 vistas, anchos 320 a 1920, Claro, Oscuro y Sistema, y texto al 200 % en los anchos estrechos | 324 combinaciones, 0 desbordes al cierre. El botón de ayuda queda en 44 px a 390 px. Se corrigió el estiramiento del botón, el diálogo, los accesos rápidos y el corte de «Panel Principal» | PASS de la matriz emulada. Lector físico y equipos reales siguen NOT TESTED |
| E11 | FIN05-D09 sin origen detenido | No se cambió la versión del Service Worker | Navegador nuevo con 5266 apagado: pantalla «Sin conexión», sin cifras. Al volver el origen se recuperó la operación `3e8ca987-780e-4252-8644-2fa5715cf6f3` como una sola venta, folio `V-001014`. La caché pública solo tiene la pantalla y los iconos | PASS. Cierra D09 en navegador. Android e iOS físicos siguen NOT TESTED |

### Normas

No se duplicaron reglas. EXPORT-02 ya prohibía afirmar un panel congelado que el archivo no tiene. La comprobación nueva es el XML. `tests/referencias-visibles.mjs` falla si vuelve un UUID recortado como referencia visible; eso no lo cubría el detector de etiquetas COP.

### Pruebas de esta fase

| Prueba | Resultado |
| --- | --- |
| `FolioYGuiaTest` y `FolioConcurrenciaTest` | PASS. La carrera se ejecutó en 3366 |
| `SesionTest`, `OperacionComercialTest`, `ConciliacionFinanzasTest`, `PagoGastoTest` | PASS después de retirar de 3369 el residuo de una carrera corrida por error en esa base. La revisión 3367 no se tocó en esa limpieza |
| Node, TypeScript, ESLint, Pint, `git diff --check` | PASS |
| Chrome en 5267 | Búsqueda, cotejo, Excel, matriz visual y PWA según la tabla |

La venta de control sigue en SQL: folio 3, 500000, 200000 registrados, 120000 confirmados.

### Dictamen de 05E

ME-FIN-05E — TECHNICAL GAPS CLOSED / FINANCIAL INTEGRITY VERIFIED / CROSS-ROLE REGRESSION PASS FOR FINANZAS, VENDEDOR AND ADMINISTRACIÓN / READY FOR OWNER ACCEPTANCE.

Queda diferido, sin convertirlo en PASS: congelar filas de Excel, selectores por nombre y recorridos con sesión de Graduando, Institución y Colaborador, porque este entorno no tiene esas cuentas. La aceptación humana no se presume.

## ME-FIN-FINAL — Cierre operativo

Checkpoint de partida `1ea30904d2566b67831515ae42e4a4340cbf2500`. Develop de referencia `041a9826f9f70ae74c4353b0beeff75ba9aeb87a`. No se abrió PR, no hubo merge ni despliegue. La congelación de encabezados queda como limitación aceptada por el propietario, no como PASS.

| ID | Qué se hizo | Evidencia | Estado |
| --- | --- | --- | --- |
| FINAL-01 | `GET /api/comercial/gastos/propios`. Pestañas Pendientes de pago y Mis pagos registrados. Solo `confirmado_por` de la sesión | `PagoGastoTest::test_las_constancias_propias_sobreviven_al_reingreso_y_no_revelan_pagos_ajenos` | PASS de API. La pregunta 30 sigue abierta |
| FINAL-02 | Selectores dependientes. El evento se rotula con fecha, lugar e institución. `GET /api/comercial/conciliacion/ambitos` solo incluye venta o gasto | `ConciliacionFinanzasTest::test_los_ambitos_solo_nombran_instituciones_eventos_y_ceremonias_con_movimiento`. El corte de la ceremonia con venta devolvió `vendido_cop` 10000 | PASS. Sustituye el BLOCKED de E07 sin borrar ese registro |
| FINAL-03 | Sin campos bancarios nuevos, sin talonario, sin gasto urgente y sin acción visible de esa solicitud | Preguntas 16 y 32 siguen abiertas. No hay control nuevo en Gastos | Diferido, como se pidió |
| FINAL-04 | Se conservan los Excel de 05E. El corte escribe el nombre del ámbito cuando el selector lo tiene. Sin dependencia nueva | `tests/finanzas-excel.mjs` sigue exigiendo la ausencia de `<pane>` | Limitación aceptada. No es PASS de congelar filas |
| FINAL-05 | Administración, Vendedor y Finanzas ya tenían recorridos en F4 y 05E. La revisión 3367 tiene 2 administradores, 4 vendedores y 7 finanzas, y ninguna cuenta de Graduando, Institución o Colaborador | Conteo SQL de `rol_user` en 3367. No se crearon cuentas de portal en la base de aceptación | PASS reutilizado para los tres roles internos. Sesiones reales de los tres portales: NOT TESTED |
| FINAL-06 | Las pestañas y los selectores reutilizan controles nativos y los temas existentes. La matriz de 324 combinaciones de 05E cubre las vistas que no cambiaron de estructura | Chrome en 5267, tema oscuro, anchos 320 a 1920. Desde 390 px el texto quedó al 200 %. Desborde 0. La etiqueta visible fue «Colegio Altamira» y al elegir institución se limpió el evento | PASS emulado. Teléfonos físicos: NOT TESTED |
| FINAL-07 | `ME-REG-RELATION-01` y `ME-REG-ACCEPTANCE-FIRST-01` nuevos. `ME-REG-CROSSROLE-02` queda cubierto por la ampliación de `ME-REG-CROSSROLE-01` | STANDARDS, DESIGN, ME-QA-PROTOCOL, ME-LESSONS y AGENTS | Documentado |
| FINAL-08 | Preguntas 25, 27, 29 y 30 actualizadas. 16 y 32 sin cambio de estado | ME-PREGUNTAS-ERNESTO | Abiertas. Ninguna se marcó resuelta por Ernesto |
| FINAL-09 | Sin migración nueva. 000023 no se edita ni se revierte. 000024 sigue aplicada y su `down` no borra folios | Las tres bases QA tienen 28 migraciones y 0 pendientes | Procedimiento documentado abajo. No se tocó producción |
| FINAL-10 | Venta de control sin consumo. Pruebas de la fase sobre la base transaccional y lectura en 3367 | Folio 3: precio 500000, registrado 200000, confirmado 120000. No hubo POST de pago en el recorrido de Chrome | PASS de las cifras. Los tres portales siguen NOT TESTED |

### Liberación futura de los folios

Antes de aplicar 000023 y 000024 en un entorno real: respaldo completo, restauración de prueba, y ventana sin altas de venta mientras se asignan los folios históricos. Comprobar que no hay folios duplicados ni huecos no explicados, que `secuencias.venta` queda en el máximo emitido y que una operación offline ya enviada reutiliza su `operation_id` sin pedir otro folio. No ejecutar `migrate:rollback` de 000023 después de comunicar folios: borraría la columna. El `down` de 000024 ya es vacío a propósito. La recuperación es restaurar el respaldo, no revertir el esquema. Esta comprobación ya se hizo en copias aisladas durante 05E. No se repitió sobre producción.

### Guía breve para la aceptación humana

Entorno de revisión: `http://127.0.0.1:5267/comercial/finanzas`. Las contraseñas salen del almacén protegido, no de este documento. No usar la cuenta de primer ingreso reservada.

1. Entrar como Finanzas y abrir Gastos. Pendientes de pago muestra lo que otra cuenta creó.
2. Registrar un pago de un gasto ajeno. Cerrar sesión y el navegador. Volver a entrar y abrir Mis pagos registrados. La constancia coincide con el pago y no aparece un segundo registro.
3. Abrir Conciliación. Elegir institución, luego evento y ceremonia. Limpiar los filtros. Comparar una cifra con el mismo corte sin ámbito.
4. Entrar como Vendedor y buscar el folio `V-000003`. Las seis cifras siguen en 500.000, 200.000, 120.000, 80.000, 380.000 y 300.000.
5. Los pasos 2 y, si se registra una venta nueva, cualquier alta, consumen datos de prueba. La consulta del folio y de Conciliación no los modifica.

La aceptación humana, los teléfonos físicos y la producción no se presumen.

## Recuperación de la entrega

El 16 de diciembre de 2026 el propietario abrió la revisión en Brave y vio el botón Actualizar y la etiqueta Pesos colombianos. Esos textos solo están en `index-Din3zPiE.js`, compilado el 14 de diciembre a las 20:35. Ese archivo seguía respondiendo HTTP 200 en el puerto 5267. El HTML vigente ya apuntaba a otro bundle y enviaba `Cache-Control: no-store`, pero las vistas `?vista=` no vuelven a pedir el documento. Brave tenía visitas a las 01:08 y a las 08:53 del mismo día. El código en Git no estaba desactualizado: la página abierta no lo ejecutaba.

La corrección retira del directorio servido los `index-*.js` que el HTML ya no referencia. Si el navegador pide uno retirado, recibe un script que abre la compilación publicada sin borrar IndexedDB. El Service Worker 6 relee el documento en cada navegación y, cuando sustituye a un worker anterior, vuelve a abrir las pestañas del origen. La aplicación también compara, al recuperar el foco, el bundle ejecutado con el HTML publicado.

Comprobación posterior en un contexto nuevo de Chrome: el documento ejecutó `/assets/index-yXpB88I8.js`. No había botón Actualizar ni etiqueta COP. Se vieron la ayuda, las tres pestañas de Recaudos, la columna Vendedor, el folio, Mis pagos registrados y el selector Institución con el nombre Colegio Altamira. `node tests/entrega-servida.mjs` contra `http://127.0.0.1:5267` quedó en PASS. La venta folio 3 no se modificó. Las sesiones de Graduando, Institución y Colaborador siguen sin ejecutarse.

## Ajuste de los estados de recaudo

La columna Estado ocupaba el 10 % de una tabla de ancho fijo y el indicador se partía. `EstadoOperativo` admite `continuo` solo para «Por verificar» y «Confirmado». La tabla de recibos usa el ancho del contenido para esa columna. Las frases largas de otros roles siguen pudiendo ocupar más de una línea. En Chrome, «Por verificar» y «Confirmado» quedan en una línea, con el icono en 16 px. El cambio voluntario de contraseña usa la prueba de identidad del ingreso: si sigue vigente, Mi perfil solo pide la contraseña nueva. Si caducó, una confirmación aparte renueva la prueba. La cuenta `f3-finanzas@example.invalid` no está clasificada como identificador sin buzón, así que conserva la recuperación por correo. En la base de pruebas se recorrieron Colaborador, Graduando e Institución: cada uno llegó a su destino, vio la ayuda y recibió 403 al consultar el panel de Finanzas. La venta folio 3 no se usó para escribir.

## Compuerta final

En `index-CJSdkvZn.js`, Recaudos a 320 px con texto al 200 % dejó el desborde de la página en 0. El contenedor de la tabla conserva 50 px de desplazamiento interno. «Por verificar» midió 48 px de alto, una sola línea. Durante un pago y una confirmación en la base de pruebas, la compilación nueva no sustituyó el documento mientras la respuesta estaba pendiente; al terminar hubo una sola recarga. Cada movimiento quedó una vez, con su `operation_id`. En revisión, la API de `V-000003` devolvió 500000, 200000, 120000, 80000, 380000 y 300000; la pantalla mostró 500.000, 120.000, 80.000 y 380.000. Un recaudo y un gasto independientes se registraron aparte. El Excel de conciliación se generó con las hojas Registros y Resumen. La cuenta `f3-fin-sinbuzon-gate3@example.invalid` es Finanzas sin buzón: el primer ingreso no pidió la contraseña actual, el perfil no ofrece recuperación por correo y Administración pudo emitir una temporal.
