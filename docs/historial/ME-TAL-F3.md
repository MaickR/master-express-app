# ME-TAL-F3 · Inventario físico de Taller

Checkpoint de partida `11caf94b3bfca10c5854c9b42a9a5bee2d9ccb4a` en `feat/inventario-base`, igual a `origin/feat/inventario-base`. `main` y `develop` no se modifican. No se abre PR ni se despliega.

## Matriz de requisitos

Estados: PASS, FAIL, BLOCKED, NOT TESTED, DEFERRED y LIMITACIÓN ACEPTADA. Una implementación sin prueba queda NOT TESTED. Un PASS de API no acredita la interfaz.

| ID | Requisito | Implementación | Prueba | Resultado | Evidencia |
| --- | --- | --- | --- | --- | --- |
| F30-01 | Ningún error local deja ocupado el formulario | `useEscritura` en `escritura-taller.jsx`: el bloqueo por operación incierta no marca ocupado; `enCurso` se limpia en `finally`; la revalidación posterior no mantiene «Guardando…»; una intención resuelta nunca se reutiliza | Navegador `f30.mjs`, `f30b.mjs` | PASS | Respuesta perdida después del commit (interceptada en CDP), aviso de bloqueo con el botón disponible, «Comprobar resultado», formulario liberado sin recargar y operación distinta registrada en el mismo formulario. Defectos hallados y corregidos durante la prueba: acciones inciertas visibles mientras se enviaba, «Guardando…» durante la revalidación e intención reutilizada tras comprobar. |
| F30-02 | Remontar reutiliza ruta, intención y contenido inciertos en todos los destinos; sin constancias ajenas; aislamiento de cuenta | Memoria de pestaña por cuenta y destino para todos los `useEscritura`; aviso global `PendientesDeComprobar`; la constancia anterior se retira al editar | Navegador `f30.mjs`, `f30b.mjs` | PASS | Desmontar y volver a la ceremonia conserva la misma operación; repetir devuelve la constancia original (revisión +1, una sola escritura); Rosa no ve la operación de Helena en la misma pestaña; Helena la recupera al volver a entrar sin recargar; tras revocar, comprobar y repetir no escriben ni descartan; al volver a autorizar se recupera la constancia. La pérdida de la intención por una recarga completa, pendiente en esa prueba, se corrigió después: ver F3I-03. |
| F30-03 | Cantidad inválida en la corrección no se omite; la revalidación conserva la edición | `validarCantidad` y `Necesidad` con estado controlado, revisión base y aviso «Esta necesidad cambió mientras la editabas» | Navegador `f30.mjs` | PASS | Vacío, 0, −3, 2.5, 1e3, «cuatro», 100001 y 04 muestran el error junto al campo (`aria-invalid`, `aria-describedby`) y no envían nada; una revisión nueva del servidor conserva el 6 escrito; guardar sobre la revisión vieja devuelve 409 y la edición sigue. Menor que el trabajo ya repartido: mensaje local y 422 del servidor. |
| F30-04 | Trabajo mixto coteja React, API y SQL; 42 estolas preservadas | Historial de producción con confirmaciones, asignaciones, correcciones y cambios de características, y avances marcados como del grupo o de graduandos | SQL, API y navegador `f30c.mjs` | PASS | Renglón mixto: 4 confirmadas = 0 + 3 + 1, colectivo 0/2/1, individual 0/1/0, pendientes 3, en SQL, API y pantalla. La contradicción venía del historial, que solo mostraba avances: ahora dice «Se confirmaron 3», «Se asignó 1 a graduandos dentro de las confirmadas» y «Confirmadas de 3 a 4: Se corrige solo la cantidad». 42 estolas: 4/8/30, colectivo 3/6/29, individual 1/2/1, pendientes 12. |
| F30-05 | Pestaña antigua recibe la compilación vigente sin perder edición ni duplicar | `main.tsx`: vigilante independiente del Service Worker y del contexto seguro; ediciones detectadas por valor al enfocar; una sola recarga por compilación; aviso de versión pendiente | Dos compilaciones `f30d.mjs` | PASS | En `http://127.0.0.1:5191` el contexto es seguro y el worker controla la página, así que HTTP no era la causa en esta revisión. Con 9 escrito la pestaña A no recargó y mostró el aviso; al terminar la edición pasó una vez de `index-qd8idahD.js` a `index-DtHmM5KA.js`, que es el único bundle cargado; 0 recargas en 65 s y 0 escrituras. |
| F3A-01 | Navegación Panel Principal, Ceremonias, Producción, Inventario | `panel-taller.jsx` agrega el destino Inventario | Navegador `f3.mjs` | PASS | La navegación muestra «Panel Principal · Ceremonias · Producción · Inventario». |
| F3A-02 | Inventario con Existencias, Movimientos y Ubicaciones | `inventario-taller.jsx`: `InventarioTaller` con tres destinos en la URL (`vista`, `ubicacion`, `articulo`, `movimiento`) | Navegador `f3.mjs`, `vis.mjs` | PASS | Los tres destinos, la ficha del artículo y la constancia del movimiento se abren desde la URL y conservan el foco en el título. |
| F3A-03 | Apartadas, entregadas, prestadas e incidencias desde la ceremonia y desde Inventario | «Prendas físicas» en el detalle de la ceremonia; en Existencias, las tablas «Prestadas, pendientes de devolución» e «Incidencias» | Navegador `f3.mjs` | PASS | En la ceremonia: necesarias, apartadas para ceremonias, entregadas, prestadas pendientes de devolución, por cubrir, disponibles, faltantes e incidencias. En Inventario: indicadores y tablas de la ubicación. |
| F3A-04 | Reglas visuales, vocabulario, sin identificadores técnicos ni Actualizar | `inventario-taller.jsx`, `inventario-admin-taller.jsx`; `Indicador` muestra «—» cuando el dato es desconocido | Navegador `vis.mjs`, `f3.mjs` | PASS | Ocho anchos × tres temas en nueve pantallas (seis de Taller y tres de Administración): sin desborde, sin áreas táctiles menores de 44 px, sin contraste bajo, sin UUID ni identificadores técnicos y sin botón «Actualizar». Textos «Apartadas para ceremonias» y «Prestadas, pendientes de devolución» presentes. |
| F3A-05 | Vacío, error, permiso insuficiente y desconexión comprensibles | `AvisoInventario`: sin red, 429, error, acceso retirado y vacío | Navegador `vis.mjs` | PASS | Vacío «No hay artículos con ese nombre.»; permiso (404) «Esa información ya no está en tu autorización.»; desconexión «Sin conexión. Esta información puede estar desactualizada. Se consultó…»; error 500 «No se pudo consultar» con «Reintentar». Defecto hallado y corregido: sin red la consulta quedaba en «Consultando…» porque TanStack Query la pausa en lugar de fallar. |
| F3A-06 | Catálogo único de F2 | El inventario usa `articulos_taller`; no hay otro catálogo | Código y API | PASS | Existencias lista los artículos del catálogo de Producción. Uno inactivo solo aparece si ya tiene existencias. |
| F3B-01 | Apta, segregada, por inspeccionar, apartada, disponible y prestada separadas | Columnas y restricciones CHECK en `existencias_taller`; la custodia aparte | PHPUnit `TallerInventarioTest` y navegador | PASS | Cada condición tiene su columna e indicador; dañadas y por inspeccionar no suman a disponibles. |
| F3B-02 | Disponible = apta − apartada en la ubicación | `saldo()` y proyecciones | PHPUnit y navegador | PASS | 38 − 30 = 8; 18 − 10 = 8; 35 − 10 = 25. |
| F3B-03 | Prestadas fuera no cuentan como existencias | Préstamo resta aptas y apartadas y crea custodia | PHPUnit y navegador | PASS | Tras prestar 20: aptas 18 y prestadas 20 en su propia columna. |
| F3B-04 | Solo piezas enteras; otra unidad sin contrato queda bloqueada | `UNIDAD = pieza`, `validarCantidad` y validación `integer` | PHPUnit y navegador | PASS | Un artículo en otra unidad muestra «Se mide en …» y responde 422. 2.5, −3, 04 y textos se rechazan junto al campo. |
| F3B-05 | Ubicaciones administrables desde Administración | `inventario-admin-taller.jsx`: crear e inactivar con revisión | Navegador `f3.mjs` paso 1 | PASS | «Bodega principal QA» se creó por la interfaz. Un nombre repetido responde 422 «Ya existe una ubicación con ese nombre». |
| F3B-06 | Concesión nominativa por ubicación; la ceremonia no la concede | `concesiones_ubicacion_taller`; `UbicacionesDeCuenta` en Acceso de Taller | PHPUnit, procesos y navegador | PASS | Rosa tiene ceremonia pero no ubicación: 0 ubicaciones, POST 404. La revocación corta escrituras y constancias y conserva el historial. |
| F3B-07 | «Sin conteo inicial» distinto de cero verificado | `conteo_inicial_en` nulo frente a un conteo en cero | PHPUnit y navegador | PASS | Toga sin contar: saldo nulo, «Sin conteo inicial». Banda contada en cero: «Quedó registrado un conteo inicial en cero». |
| F3B-08 | Conteo inicial completo y no duplicable | Exige las tres cantidades; 409 si ya existe | PHPUnit y navegador | PASS | Un campo vacío muestra «Escribe la cantidad. Si no hay, escribe 0.»; repetirlo responde 409. |
| F3B-09 | Entrada de material | `registrarEntrada` tipo material, solo para consumibles | PHPUnit y navegador | PASS | Hilo dorado: 50 + 20 = 70 disponibles (MI-000014). |
| F3B-10 | Entrada explícita de prendas terminadas sin doble acreditación | Tipo prendas, solo para terminadas y reutilizables; las elaboradas entran con `ingresarProduccion` hasta las listas | PHPUnit y navegador | PASS | Medalla +10 (MI-000011). Entrada manual de Banda: 422. Un segundo ingreso desde producción: 422 «Todas las prendas listas de este trabajo ya están en el inventario». |
| F3B-11 | Consumo autorizado | `consumir`, solo consumibles y ≤ disponibles | PHPUnit y navegador | PASS | Consumo de 71 rechazado junto al campo («Solo hay 70 disponibles»); consumo de 15 registrado; saldo 55. |
| F3B-12 | Reporte de daño o diferencia e inspección | `reportarDano`, `inspeccionar` y `reportarDiferencia` (solo incidencia) | PHPUnit y navegador | PASS | Daño de 1 toga: MI-000005 con IN-000002; dañadas 2, disponibles 24. Inspección de medalla: 1 apta. |
| F3B-13 | Movimiento con actor, fecha, referencia, artículo, ubicación, cantidad, unidad, condición, motivo y causa | `movimientos_inventario` con nombres guardados, detalle y saldo | PHPUnit y navegador | PASS | La constancia MI-000005 muestra artículo, ubicación, cantidad, condición, motivo, quién registró y el saldo resultante. |
| F3B-14 | Movimiento, saldo, auditoría y constancia en una transacción | `operar()` dentro de `DB::transaction` | PHPUnit | PASS | La operación, sus movimientos, las incidencias y la constancia se escriben juntos. |
| F3B-15 | Idempotencia por actor e intención con huella | `operaciones_taller` con huella SHA-256 | PHPUnit, procesos y navegador | PASS | Un doble envío deja una sola escritura; con la respuesta perdida, comprobar devuelve la constancia y queda una sola devolución de toga. |
| F3B-16 | Bloqueo ordenado y permisos revalidados en la transacción | Orden de bloqueo: cuenta → renglón → concesión de ceremonia → concesión de ubicación → existencia → apartado o custodia | `TallerInventarioConcurrenciaTest` | PASS | Revocación y suspensión en ambos órdenes: antes del bloqueo se rechaza; con el bloqueo tomado, la escritura termina completa. |
| F3B-17 | Sin saldo negativo | Columnas sin signo, CHECK y comprobaciones previas | PHPUnit y procesos | PASS | Al final de las carreras ningún saldo es negativo ni tiene más apartadas que aptas. |
| F3B-18 | Revisión desactualizada responde 409 | Revisión de existencia, apartado, custodia o renglón | PHPUnit | PASS | Una revisión vieja responde 409 con un mensaje que dice qué revisar. |
| F3B-19 | Constancia autorizada recuperable | `/api/taller/operaciones/{intención}` exige la concesión de ubicación vigente | PHPUnit y navegador | PASS | Tras cerrar sesión y volver a entrar, el aviso global permitió comprobar la devolución; con la ubicación revocada, 404. |
| F3B-20 | Historial inmutable; bajas, pérdidas y correcciones diferidas | No hay rutas de edición ni de borrado; la diferencia solo deja incidencia | PHPUnit y código | PASS | PUT, PATCH y DELETE sobre movimientos responden 404 o 405. La diferencia no cambia el saldo. Las bajas quedan DEFERRED. |
| F3C-01 | Apartar disponible, parcial y con faltante | `apartar` y formulario «Apartar para esta ceremonia» | PHPUnit y navegador | PASS | 43 se rechaza localmente («Solo faltan 42 por cubrir»); se apartan 30; quedan 12 por cubrir y 4 faltantes. |
| F3C-02 | Sin apartados automáticos | Solo por petición explícita | PHPUnit y código | PASS | Ni confirmar una necesidad ni producir aparta nada. |
| F3C-03 | Dos ceremonias no usan la misma disponibilidad | Bloqueo de la existencia | Procesos | PASS | Dos ceremonias piden las últimas 8 a la vez: una las obtiene y la otra recibe 422. |
| F3C-04 | Liberar pendientes sin tocar lo entregado | `liberar` | PHPUnit | PASS | Las liberadas vuelven a disponibles; lo entregado y lo prestado no cambia. |
| F3C-05 | Entrega y préstamo distintos, sin doble descuento | Salida decidida por la modalidad | PHPUnit y navegador | PASS | Banda: entrega definitiva de 3, sin custodia, 2 aptas. Toga: préstamo con custodia. |
| F3C-06 | Préstamo crea custodia | `custodias_taller` | PHPUnit y navegador | PASS | El préstamo de 20 aparece en «Prestadas, pendientes de devolución». |
| F3C-07 | Prenda individual vinculada a la inscripción; sin homónimo indistinguible | `personaLista` y `distinguible` | PHPUnit | PASS | Solo la persona con su prenda lista; un homónimo indistinguible se rechaza. |
| F3C-08 | No exceder necesidad ni preparación | Límites por lo que falta cubrir y por lo listo sin salida | PHPUnit y navegador | PASS | Prestar 26 con 25 preparadas: «Solo puedes prestar 25». Sin preparación no sale nada. |
| F3C-09 | Devolución parcial o completa por condición; exceso rechazado | `devolver` | PHPUnit y navegador | PASS | 17 aptas y 1 dañada; devolver 3 con 2 pendientes: 422. |
| F3C-10 | Custodia conservada tras cambio de fecha o cancelación | La custodia no depende del estado de la ceremonia | PHPUnit | PASS | Con la ceremonia cancelada, la custodia sigue y se puede devolver y liberar. |
| F3C-11 | Cancelación bloquea despachos y permite devoluciones | `ceremoniaCancelada` | PHPUnit y navegador | PASS | En la ceremonia cancelada no hay formulario para apartar y la API responde 422; la devolución se permite (PHPUnit). |
| F3N-01 | 38 aptas, 30 apartadas, 8 disponibles, 12 por cubrir, 4 faltantes | Caso de togas | React, API y SQL | PASS | `{aptas 38, apartadas 30, disponibles 8, prestadas 0, por cubrir 12, faltantes 4}`. |
| F3N-02 | Préstamo de 20: 18, 10, 8 y 20 | Caso de togas | React, API y SQL | PASS | `{aptas 18, apartadas 10, disponibles 8, prestadas 20}`. |
| F3N-03 | Devolución de 18: 35, 1, 36, 10, 25 y 2 | Caso de togas | React, API y SQL | PASS | `{aptas 35, dañadas 1, físicas 36, apartadas 10, disponibles 25, prestadas 2}`. |
| F3N-04 | Repetir la devolución no incrementa | Misma intención | PHPUnit y navegador | PASS | Una sola devolución de toga en el historial después de la respuesta perdida y la comprobación. |
| F3N-05 | Elaborada, entrada explícita y consumible con ciclos distintos | Banda, Medalla e Hilo dorado | PHPUnit y navegador | PASS | Banda: cero verificado → ingreso de 5 → apartar 5 → entregar 3. Medalla: entrada de 10 e inspección. Hilo: 50 + 20 − 15 = 55. |
| F3R-01 | Siete roles; Administración sin escritura física | Gates y concesiones | PHPUnit y navegador | PASS | Administración: escritura física 403 y supervisión sin botones de registro. Vendedor: GET y POST de inventario 403. |
| F3R-02 | Venta 180.000 y abono 50.000 preservados | Sin cambios en ventas ni en dinero | SQL antes y después de 000027 | PASS | `ventas` 1 de 180000 y `abonos` 1 de 50000, idénticos antes y después de migrar. |
| F3R-03 | Graduando, Institución y Colaborador sin datos de inventario | Políticas de Taller por rol | HTTP y navegador `roles.mjs` | PASS | Los tres reciben 403 en el inventario y en la supervisión, sin «Inventario» en su navegación y sin errores de consola. |
| F3R-04 | Sin reglas automáticas por venta o recaudo | El inventario no lee ventas ni abonos | Código y PHPUnit | PASS | `InventarioTaller` no consulta `ventas`, `abonos` ni `pagos`. |
| F3R-05 | 42 estolas: 30 listas, 8 en elaboración, 4 por hacer | Renglón 1 sin tocar | SQL | PASS | Renglón 1: confirmadas 42, revisión 10; colectivo 3/6/29 e individual 1/2/1, iguales antes y después. |
| F3R-06 | Preguntas 22 y 33–40 y nuevas en el registro de Ernesto | «Avance provisional en ME-TAL-F3» | Documento | PASS | 22 y 33–40 con la regla aplicada; nuevas 41–46. Todas abiertas. |
| F3I-01 | Prendas personalizadas no se confunden entre trabajos, características ni ubicaciones | `apartar`: cuota propia por ubicación con los movimientos `entrada_produccion` y los apartados de esa ubicación; cada daño en la ubicación se descuenta de lo asegurable de cada trabajo | PHPUnit MySQL | PASS tras corrección; restricción provisional | Primero: un trabajo con prendas en la Bodega A apartaba 5 en la Bodega B, donde solo había prendas de otro trabajo. Después: con dos trabajos (5 y 4) y 2 piezas separadas por daño, el primero todavía podía apartar 5 (200 en lugar de 422). Ahora el primero aparta como máximo 3 y el segundo 2, y lo ingresado después del daño vuelve a contar. `test_la_prenda_personalizada_no_se_confunde_entre_trabajos_ni_ubicaciones` y `test_el_dano_no_deja_apartar_prendas_personalizadas_de_otro_trabajo`. La restricción puede rechazar piezas que en realidad sí eran del trabajo; preguntas 42 y 46 abiertas. |
| F3I-02 | La cantidad confirmada no baja de los compromisos físicos | `ProduccionTaller::actualizarNecesidad`: piso = apartadas pendientes + entregadas + prestadas | PHPUnit MySQL | PASS tras corrección | Reproducido: con 30 apartadas, bajar la necesidad de 42 a 10 devolvía 200. Ahora 422 con el mensaje «Libera primero lo apartado que sobre»; 30 se acepta, 29 no, y tras liberar 20 se permite 10. `test_la_cantidad_confirmada_no_baja_de_los_compromisos_fisicos`. Ya protegían las prendas listas ingresadas y las despachadas. |
| F3I-03 | Una recarga completa durante una operación incierta conserva su identidad y no duplica | `pendientes-taller.js`: ruta, intención, contenido y descripción se guardan en `localStorage`, por cuenta y destino, antes de enviar. `useEscritura` las restaura como inciertas y las borra con un resultado definitivo o con «Dejar de comprobar». Sin almacenamiento, no se envía | `tests/taller-pendientes.mjs`, navegador `recarga.mjs` y SQL | PASS tras corrección | Antes: la intención vivía en la memoria de la pestaña; las entradas de material, de prendas terminadas y la diferencia no llevan revisión y repetirlas las acreditaba otra vez. El 409 por revisión solo protegía las demás. Ahora: respuesta perdida después del commit, recarga y reintento dejan una operación y un movimiento en la base. Ver «Recuperación tras recarga». |
| F3I-04 | Indicadores no muestran datos parciales o desconocidos como totales o ceros | `Indicador` con «—» y «Sin dato todavía»; etiquetas «Sin conteo inicial en esta página», «Sin conteo inicial en esta búsqueda» e «Incidencias recientes (las 50 últimas)» | Navegador `vis.mjs` y lectura de código | PASS tras corrección | Antes, «Prestadas», «Incidencias registradas» y «Artículos sin conteo inicial» mostraban 0 mientras cargaban, fallaban o venían por páginas (veinte artículos por página; cincuenta incidencias). Ahora un dato ausente se muestra como «—», y con una búsqueda activa la etiqueta dice que la cifra es de esa búsqueda. |
| F3I-05 | Formularios reaccionan a cambios de permisos, ubicaciones y disponibilidad | Bloqueo de concesión en cada operación; revisión de la existencia o del apartado; refresco automático | PHPUnit de concurrencia y navegador | PASS | Revocar una ubicación mientras se opera rechaza la operación (concurrencia, ambos órdenes); una revisión vieja devuelve 409; la ceremonia cancelada bloquea apartar y despachar y permite devolver; sin concesión de ubicación, 404 en la interfaz y en la API. |
| F3I-06 | Las tablas adaptables funcionan en la compilación real de producción | `TablaAdaptable` con contenedores | Navegador sobre `vite preview` de `dist` | PASS | La matriz se midió sobre la compilación servida, no sobre el servidor de desarrollo: tabla en anchos amplios y tarjetas en angostos, sin desborde de 320 a 1920 px. |
| F3I-07 | Rutas incorporadas a la lista aprobada corresponden al alcance autorizado | `IdentidadSinExposicionTest` | Prueba Feature | PASS en alcance; FAIL heredado en la prueba | Las 56 rutas agregadas son de `api/taller/*` y `api/administracion/taller/*` (14 de administración, 12 de inventario, 9 de ceremonias, 9 de renglones, 3 de artículos, 3 de producción, 2 de apartados y 1 de capacidades, custodias, operaciones y panel). La prueba sigue en FAIL por cinco rutas ajenas a Taller que la lista no aprueba desde antes de F3. |
| F3D-01 | Recorrido operativo de 14 pasos en navegador | `f3.mjs` | Navegador | PASS | Ejecución única sobre `index-OrJftMUy.js` con datos nuevos (artículo «Toga F3W»): 43 comprobaciones PASS, 0 FAIL, código de salida 0 y consola sin errores. Ver «Recorrido de 14 pasos». |
| F3D-02 | Carreras y pruebas de integridad MySQL en ambos órdenes | `TallerInventarioConcurrenciaTest` | Procesos | PASS | OK (1 prueba, 67 aserciones). |
| F3D-03 | Migración desde F2 y desde cero | 000027 con `down()` | MySQL | PASS | Desde F2 en la base de revisión: 59 s, sin cambios en los valores de control. Desde cero en un esquema propio desechable: migración, rollback y remigración; esquema eliminado. Respaldo previo guardado. |
| F3D-04 | Matriz visual de ocho anchos y tres temas | `vis.mjs` | Capturas y mediciones | PASS | Matriz completa con `index-Bm6glENb.js`: 9 pantallas × 24 combinaciones. Tras el último cambio (`Indicador`, listas nulas) se repitió con `index-DmTAj7_u.js` en Existencias y Artículo (24 + 24). No se repitió tras las correcciones de cierre: no cambian rejillas ni tablas (una etiqueta, apertura de la sección plegada y la constancia existente en el aviso global). Limitación: la ficha de constancia de un movimiento no tiene pantalla propia en la matriz; su contenido se acredita en F3D-11 del recorrido. |
| F3D-05 | Texto al 200 %, teclado, foco, contraste y táctil | `vis.mjs` | Navegador | PASS | Existencias, Artículo y Ceremonia: sin desborde ni recortes con texto raíz al 200 % y con zoom equivalente a 640 px; 43–44 paradas con Tab, todas con indicador visible. Defectos hallados y corregidos: la rejilla de seis indicadores recortaba las etiquetas al 200 % (ahora `auto-fit`) y los campos de fecha perdían el contorno al pasar al selector (ahora `focus-within`). Limitación: lector de pantalla y teléfono físico en HUM-02. |
| F3D-06 | Regresión de siete roles | `roles.mjs` | Navegador y HTTP | PASS | Administración (inventario 403, supervisión 200, pestaña «Inventario de Taller»), Vendedor, Finanzas, Colaborador, Graduando y Institución (403/403, sin Inventario) y Taller (200/403): sin errores de consola. Condición de entorno: el panel de Administración muestra «No se pudo consultar el total de gastos» porque `gastos.habilitados` está desactivado en el servidor de QA (503 de `GastoPolicy`); es ajena a F3 y el guion la excluye de forma explícita. Ejecutada antes de las correcciones de cierre, que no cambian rutas ni permisos; el recorrido final repite la supervisión de Administración y el rechazo a Vendedor. |
| F3D-07 | TypeScript, ESLint, build, Pint, MySQL de Taller y `git diff --check` | Comandos | Comandos | PASS | `tsc` y `eslint` sin errores; build servido; Pint aprobado; `git diff --check` limpio; seis suites MySQL de Taller y la prueba de persistencia en OK, con código de salida 0 (ver «Resultados de pruebas»). La suite global no pasa: ver F3D-08. |
| F3D-08 | Suite global de PHPUnit | Comandos | Comandos | FAIL heredado / BLOCKED de entorno | No se declara que la suite global pase. Ver «Clasificación de regresiones». Ningún fallo es regresión de F3. |
| F3E-01 | Compilación servida en 5191 y ejecutada por el navegador | `npm run build` y `vite preview` | HTML servido y bundle | PASS | `http://127.0.0.1:5191/` sirve `index-OrJftMUy.js`, el mismo `dist/assets` generado y el que cargó el navegador en el recorrido final y en las comprobaciones de recarga. La regresión de roles y la matriz filtrada se ejecutaron sobre `index-DmTAj7_u.js`. |
| F3E-02 | Datos sintéticos para el propietario; cuenta reservada sin usar | Base de revisión en 3391 | SQL | PASS | Ubicación «Bodega principal QA», artículos, necesidades y movimientos sintéticos, incluidos los que acumulan las ejecuciones repetidas de los guiones (sufijos R1–R4 y F3R–F3W). La cuenta reservada no tiene sesiones ni operaciones; el puerto 3328 no se usó. Control: ventas 1 por 180.000, abonos 1 por 50.000, renglón 1 con 42 confirmadas (colectivo 29/6/3 más individual 1/2/1 = 30/8/4). |
| F3E-03 | Fuentes canónicas y lecciones actualizadas | Documentos | Documentos | PASS | `ME-INVENTARIO`, `ME-PERMISOS`, `ME-PREGUNTAS-ERNESTO` (22, 33–40 y 41–46), `ME-LESSONS` y este archivo. |
| F3E-04 | Commits por bloque y push a `feat/inventario-base` | Autorizados por la instrucción de cierre focalizado | Git | PASS | Publicados: `2b58247`, `b8f9703`, `9a07ebc` y `3691870` (avance técnico). Correcciones de cierre: `b85cd98`, `8e94e00` y `219f25c`, seguidos por el commit de este documento. Es un avance técnico, no la aceptación de F3. |
| HUM-01 | Aceptación de la persona operadora real y del propietario | Fuera de esta intervención | Humana | NOT TESTED | |
| HUM-02 | Lector de pantalla y teléfono físico | Fuera de esta intervención | Física | NOT TESTED | |

## Hallazgos de F3.0

- **Contador de solicitudes compartido (heredado, corregido).** `throttle:60,1` y `throttle:30,1` sin prefijo usan en Laravel la misma clave por cuenta. Las consultas de Taller, que se renuevan cada 30 segundos y después de cada registro, consumían el cupo de escrituras: durante la prueba una corrección válida recibió 429. Cada grupo de Taller tiene ahora su prefijo (`taller-lectura`, `taller-consulta`, `taller-registro`, `taller-administracion`). Los demás módulos conservan su configuración; su contador compartido queda como hallazgo heredado fuera de Taller.
- **429 sin explicación (corregido).** El aviso decía «Revisa los datos». Ahora indica que no se guardó, cuánto esperar y que lo escrito sigue en el formulario.
- **Recuperación tras comprobar (corregido).** Después de «Comprobar resultado» el formulario conservaba la intención ya resuelta y la siguiente operación distinta recibía 409. Una intención resuelta, comprobada o descartada no se vuelve a usar.
- **Fragmento diferido de Finanzas (limitación heredada).** La compilación vacía `dist`. El único fragmento cargado a demanda es `libro-operativo`, de exportación de Finanzas y Reportes; su nombre solo cambia si cambia ese archivo. Taller no carga fragmentos diferidos.

## Recorrido de 14 pasos

Última ejecución con `f3.mjs` sobre `index-OrJftMUy.js`, con datos nuevos (artículo «Toga F3W»). El guion se reconstruyó para este cierre; las constancias citadas abajo son de la ejecución anterior y la última repite los mismos pasos. Dos ejecuciones intermedias fallaron por el propio guion: registró la inspección antes de que la ficha refrescara la revisión (la aplicación la rechazó con 409, como debe) y buscó una existencia que ya estaba en la segunda página.

| Paso | Resultado | Evidencia |
| --- | --- | --- |
| 1. Administración crea una ubicación y concede acceso | PASS | F3D-01; F3D-01b: Administración no escribe (403) |
| 2. Taller entra | PASS | F3D-02: Panel Principal, Ceremonias, Producción, Inventario; Existencias, Movimientos y Ubicaciones |
| 3. Conteo inicial | PASS | F3D-03a a 03d: sin conteo no es cero; cantidad vacía no se omite; MI-000016; 38/0/38 |
| 4. Consulta de la ceremonia | PASS | F3D-04; ceremonia cancelada bloquea apartar (F3D-CANC) |
| 5. Necesidades y disponibilidad | PASS | F3D-05; exceso rechazado en el formulario (06a) |
| 6. Apartar | PASS | 06b y 06c: 38/30/8, por cubrir 12, faltantes 4 |
| 7. Preparación | PASS | 25 preparadas sin despachar |
| 8. Prestar o entregar | PASS | 08a «Solo puedes prestar 25»; 08b préstamo de 20; 08c 18/10/8/20 |
| 9. Devolución parcial | PASS | 09a respuesta perdida; 09b 35/10/25/2, 1 dañada, 36 físicas; 14b repetir no duplica; 09c exceso 422 |
| 10. Daño | PASS | MI-000020 e IN-000004; 34/24 disponibles y 2 dañadas |
| 11. Historial y constancia | PASS | Constancia MI-000020 con saldo; sin UUID ni identificadores internos |
| 12. Supervisión de Administración | PASS | «Toga F3W 34 10 24 2 2 0» y sin botones de escritura |
| 13. Rechazo a una cuenta no autorizada | PASS | Taller sin concesión: 0 ubicaciones, POST 404, ceremonia ajena 404; Vendedor 403 |
| 14. Reingreso y recuperación | PASS | 14a aviso global de operación por comprobar; 14b una sola devolución |

Ciclos complementarios, en la misma ejecución: prenda elaborada (sin doble acreditación; 5→2 aptas con 3 entregadas), entrada explícita de prendas terminadas (13 aptas y rechazo de la elaborada) y consumible (50 + 20 − 15 = 55).

## Recuperación tras recarga

`recarga.mjs` sobre `index-OrJftMUy.js`: 22 comprobaciones PASS. La respuesta se pierde o se altera en el navegador; el servidor y la base son reales.

| Caso | Resultado | Qué se comprobó |
| --- | --- | --- |
| R01 | PASS | La intención queda guardada antes de recargar, sin credenciales ni datos de cuenta; tras recargar se ofrece recuperar y el reintento no duplica |
| R02 | PASS | Una operación legítimamente nueva, con los mismos datos, se registra |
| R03 | PASS | Otros datos quedan bloqueados hasta comprobar; escribir otra vez los mismos conserva la identidad; comprobar lee la constancia |
| R04 | PASS | Un corte antes del commit registra una sola vez al reintentar |
| R05 | PASS | Una respuesta ilegible y un 429 en el reintento mantienen la operación como incierta; termina con un movimiento |
| R06 | PASS | Si el navegador no permite guardar, no se envía y el formulario conserva lo escrito |
| R07 | PASS | La sección plegada se abre si hay algo por comprobar; fuera del formulario aparece el aviso global |
| R08 | PASS | Otra cuenta no ve la operación; la titular la recupera al volver a ingresar |
| R09 | PASS | Con la ubicación revocada no se descarta ni se escribe; al restaurar el acceso queda una sola incidencia |
| R10 | PASS | Un aviso de material de Producción se recupera tras recargar |
| R11 | PASS | Consola sin errores |

Cotejo SQL de una ejecución: siete intenciones con una operación cada una; cinco entradas con un movimiento, y la diferencia y el aviso sin movimiento; ninguna pareja de actor e intención repetida en toda la base.

Límites de esta protección, pendientes de revisión del propietario:

- La copia vive en el navegador. Otro dispositivo, otro perfil o borrar los datos del sitio pierden la identidad; queda el historial.
- No caduca. Mientras no se resuelva o se use «Dejar de comprobar», permanece en el equipo, con el texto escrito en el motivo o la descripción.
- Otra ventana puede mostrar como pendiente una operación que todavía se está enviando. Repetirla no duplica porque lleva la misma intención.

## Resultados de pruebas

| Suite MySQL de Taller | Resultado |
| --- | --- |
| `TallerInventarioTest` | OK, 5 pruebas, 287 aserciones |
| `TallerInventarioConcurrenciaTest` | OK, 1 prueba, 67 aserciones |
| `TallerFundacionTest` | OK, 8 pruebas, 170 aserciones |
| `TallerProduccionTest` | OK, 4 pruebas, 241 aserciones |
| `TallerProduccionConcurrenciaTest` | OK, 1 prueba, 49 aserciones |
| `ConcesionTallerConcurrenciaTest` | OK, 1 prueba, 91 aserciones |

Las seis se repitieron en el cierre focalizado, con código de salida 0. `node --test tests/taller-pendientes.mjs`: 5 pruebas PASS, código de salida 0.

Migración 000027: desde F2 en la base de revisión (59 s, valores de control idénticos) y desde cero en un esquema desechable (migrar, revertir y volver a migrar; esquema eliminado).

## Clasificación de regresiones

La suite global se ejecutó antes de las correcciones de backend; después se repitieron las seis suites de Taller. Esas correcciones solo alcanzan a Taller y la suite global no se repitió.

| Suite | Resultado | Clasificación |
| --- | --- | --- |
| `FinanzasTest` | FAIL: folio duplicado en `ventas.ventas_folio_unique` | Heredado: falla igual con el código de `11caf94` |
| `ProgramacionInstitucionalTest` | FAIL: 422 donde espera 201 | Heredado: falla igual con el código de `11caf94` |
| `IdentidadSinExposicionTest` | FAIL: cinco rutas ajenas a Taller sin aprobar | Heredado: en `11caf94` falla con la lista sin ninguna ruta de Taller; F3 dejó solo las cinco heredadas |
| Concurrencia de Folio, Recaudo, PagoGasto y GestionGraduandos | BLOCKED | Entorno: exigen una instancia temporal de QA con puerto y datadir propios, separada de aceptación |
| `AltaOperativaConcurrencia` | BLOCKED | Entorno: exige un datadir cuyo nombre contenga «mysql-pruebas» |
| `RegistroGraduandoConcurrencia` | NOT TESTED (omitida) | Entorno |
| Resto de las suites MySQL | OK | Sin regresión |

## Hallazgos de F3

- **Contador de solicitudes compartido (corregido).** Las lecturas del inventario consumían el cupo de otras rutas de Taller. Tienen contadores propios: `taller-inventario` (120) y `taller-administracion-inventario` (60). Un 429 ahora se explica en la interfaz.
- **Concordancia de número (corregido).** «Se separaron 1 pieza» y «1 aptas»; los resúmenes usan singular y plural.
- **Ficha del artículo dependía de la primera página (corregido).** La API filtra por artículo.
- **Sin red, «Consultando…» indefinido (corregido).** Ver F3A-05.
- **Rejilla de indicadores y foco en fechas (corregidos).** Ver F3D-05.
- **Cantidad confirmada bajo compromisos físicos (corregido).** Ver F3I-02.
- **Personalizadas entre ubicaciones (corregido).** Ver F3I-01.
- **Indicadores desconocidos como cero (corregido).** Ver F3I-04.
- **Recarga con una operación incierta (corregido).** Ver F3I-03.
- **Respuesta ilegible tratada como resultado definitivo (corregido).** Una respuesta 200 cortada descartaba la intención. Cubierto por R05a.
- **Constancia ausente desde el aviso global (corregido).** Al resolver allí, el aviso desaparecía sin decir qué pasó.
- **Atribución de daños en personalizadas (restricción provisional).** Ver F3I-01. Preguntas 42 y 46 abiertas.
- **`taller-aceptacion.ps1 -Iniciar` termina con error aunque el servidor queda arriba (herramienta).** Espera `artisan serve` y quien escucha es su proceso hijo. No se modificó.
- **Administración: «No se pudo consultar el total de gastos» (ajeno a F3).** `gastos.habilitados` está desactivado en el servidor de QA.
- **Guion de QA con perfil relativo (herramienta).** Chrome ignora `--user-data-dir` relativo; la ruta se resuelve como absoluta.

## Correcciones posteriores de ME-TAL-UX-02

Partida `8d3a030`. Intervención sobre los hallazgos de la evaluación manual ME-TAL-UX-01. Sin migraciones ni dependencias nuevas.

| Hallazgo | Resultado | Acreditación |
| --- | --- | --- |
| UX-01, 05, 11, 12 · confirmaciones, sin conexión, recuperación y entrega | PASS | Chrome: constancia única, sin envío sin red ni al reconectar, respuesta perdida con una sola escritura, aislamiento por cuenta, entrega cancelada y confirmada |
| UX-02, 03, 07, 15 · graduandos del trabajo, disponibilidad e historial | PASS | `TallerInventarioTest` (8 pruebas, 372 aserciones) y Chrome |
| UX-04, 06, 08, 09, 10, 13, 14, 18, 19 · recorrido y composición | PASS en Chrome | Escritorio, tableta y 390 px, claro y oscuro. Sin desborde en las vistas medidas |
| UX-16, 17 y DEC-01 a 04 | DEFERRED | Fuera del alcance |

Suites MySQL de Taller con salida 0: `TallerInventarioTest` 8/372, `TallerInventarioConcurrenciaTest` 1/67, `TallerFundacionTest` 8/170, `TallerProduccionTest` 4/241, `TallerProduccionConcurrenciaTest` 1/49 y `ConcesionTallerConcurrenciaTest` 1/91. `node --test tests/taller-pendientes.mjs`: 6 pruebas. La suite global y la matriz de ocho anchos por tres temas no se repitieron.

NOT TESTED: teléfono físico, lector de pantalla y aceptación humana.

## Auditoría de integración ME-TAL-F4A

Partida `d2b94ea`. Sin migraciones ni dependencias nuevas. Base de revisión `masterexpress_taller_f1` (3391), datos ficticios creados desde la interfaz. Chrome sin interfaz por CDP, una sesión por rol: exploración asistida y emulación, no aceptación humana.

### Recorrido

| Rol | Realizado | Resultado |
| --- | --- | --- |
| Administración | Evento y ceremonia, concesión, cambio de fecha, supervisión, cancelación | PASS |
| Institución | Consulta de programación y graduandos | PASS, solo lectura |
| Colaborador | Registro e inscripción de tres graduandos | PASS |
| Vendedor | Alta provisional, venta y abono | PASS con los indicadores de catálogo activos |
| Finanzas | Confirmación del abono | PASS |
| Graduando | Portal | PASS, solo lectura; no captura talla ni bordado |
| Taller | Necesidades, asignación, producción, ingreso, apartado, entrega, préstamo, devolución, daño, liberación | PASS tras las correcciones |

### Hallazgos

| ID | Severidad | Hallazgo y causa | Resultado |
| --- | --- | --- | --- |
| F4A-01 | P1 | No se podía corregir un bordado o una asignación equivocada, y un mismo texto se aplicaba a varias personas sin aviso | PASS |
| F4A-02 | P1 | Producción escribía sobre una ceremonia cancelada y la contaba como pendiente y en la capacidad | PASS |
| F4A-03 | P2 | «Ya revisé el cambio» se ofrecía para un plazo posterior a la ceremonia, que no se quita así | PASS |
| F4A-04 | P2 | Una ceremonia sin necesidades se leía en ceros | PASS |
| F4A-05 | P2 | El despacho bloqueado no llevaba a Producción | PASS |
| F4A-06 | P2 | Un rechazo se perdía si la actualización retiraba el formulario | PASS |
| F4A-07 | P2 | Una ceremonia cancelada resumía faltantes y repetía avisos | PASS |
| F4A-08 | P3 | Nombre repetido en movimientos | PASS |
| F4A-09 | P2 | La revisión local no activaba catálogo de paquetes ni gastos, y el script terminaba en error al no reconocer el proceso hijo de `artisan serve` | Script corregido; comprobación del puerto probada contra el proceso activo. NOT TESTED el reinicio de 8011 |
| F4A-10 | P3 | Administración no ve plazo, fecha ni responsable en sus tarjetas de supervisión, y Acceso de Taller exige buscar | DEFERRED |
| F4A-11 | P3 | Administración no recibe aviso del trabajo de Taller al cambiar o cancelar | DEFERRED |
| F4A-12 | P3 | Fuera de Taller: identificadores internos en el detalle de graduando y texto de vinculación contradictorio en el portal | DEFERRED |
| F4A-13 | P3 | Consultas por fila: 57 en necesidades y 51 en prendas físicas con 12 filas (44 y 34 ms) | DEFERRED |
| F4A-14 | P3 | La tabla de prendas de una ceremonia cancelada aún muestra «Por cubrir» y «Faltantes» por fila | DEFERRED |

### Verificación

| Prueba | Resultado |
| --- | --- |
| Suites MySQL de Taller: Inventario 8/372, InventarioConcurrencia 1/67, Fundación 8/170, Producción 6/316, ProducciónConcurrencia 1/49, ConcesiónConcurrencia 1/91 | PASS |
| `node --test tests/taller-pendientes.mjs` (6), `npm run lint`, `typecheck`, `build`, Pint de los archivos modificados, `git diff --check` | PASS |
| `IdentidadSinExposicionTest` | FAIL heredado: las mismas cinco rutas ajenas a Taller. La ruta nueva quedó aprobada |
| Integridad en la base de revisión: apartados, saldos, custodias, salidas, entregas repetidas y 42 trabajos | PASS, sin descuadres |
| Última unidad desde dos sesiones, respuesta perdida, sin conexión, cambio de cuenta, sesión desfasada | PASS en Chrome |
| Pantalla inicial de los siete roles a 390, 768 y 1366 px, claro y oscuro: desborde y errores de consola | PASS |
| Teléfono físico, lector de pantalla, 200 %, navegador habitual, actualización PWA y aceptación humana | NOT TESTED |

## Estabilización ME-TAL-F4B

Partida `68d7b33`. Sin migraciones ni dependencias nuevas. Misma base de revisión (3391), con datos ficticios añadidos desde la interfaz; no se borraron los de F4A. Chrome sin interfaz por CDP: exploración asistida y emulación, no aceptación humana.

### Hallazgos diferidos de F4A

| ID | Corrección | Resultado |
| --- | --- | --- |
| F4A-10 | La supervisión muestra fecha de ceremonia, plazo, responsable, saldos, plazo vencido y «Por revisar». Acceso de Taller explica cómo buscar la cuenta y conserva la búsqueda de F1 con dos letras como mínimo. El módulo ya aparece en el menú de Administración | PASS |
| F4A-11 | Al editar o cancelar un evento, Administración ve cuántos trabajos, prendas por estado, apartados y préstamos tiene Taller. Es informativo y no bloquea. Ruta `GET /api/administracion/taller/eventos/{evento}/trabajo` | PASS |
| F4A-12 | La inscripción se describe con institución, fecha, sede y ceremonia en lugar de identificadores. El portal consulta el vínculo real de la cuenta | PASS. La cuenta sin vínculo y la consulta fallida, con respuestas simuladas |
| F4A-13 | Necesidades y prendas físicas leen por lotes. El consultado y el validado al apartar comparten `saldoGarantizado` | PASS |
| F4A-14 | Una ceremonia cancelada no muestra «Por cubrir», «Faltantes» ni «Faltan» en prendas, detalle ni producción | PASS |

### Consultas antes y después

Ceremonia con 12 renglones; mediana de 15 ejecuciones en proceso. Las huellas de las respuestas coinciden antes y después.

| Consulta | Consultas SQL | Tiempo en proceso | Tiempo HTTP |
| --- | --- | --- | --- |
| Necesidades | 57 → 13 | 26,7 → 10,6 ms | 122 → 105 ms |
| Prendas físicas | 51 → 15 | 29,6 → 13,5 ms | 127 → 109 ms |

### Verificación

| Prueba | Resultado |
| --- | --- |
| `TallerProduccionTest` 6/327, `TallerInventarioTest` 9/432, `RegistrosTest` 6/150 | PASS |
| Suite MySQL completa sobre 3391: 251 pruebas, 7410 aserciones, 7 errores, 2 fallos, 1 omitida | Seis errores son de concurrencia, que exige una instancia temporal. Fallan fuera de Taller `FinanzasTest` (2) y `ProgramacionInstitucionalTest` (1), heredados desde antes de F4B |
| Concurrencia sobre instancia temporal: 8 archivos, 9 pruebas, 150 aserciones | PASS |
| Suite Feature: 18 pruebas | `IdentidadSinExposicionTest` falla por las mismas cinco rutas ajenas a Taller. La ruta nueva quedó aprobada |
| `node --test tests/taller-pendientes.mjs` (6), `npm run lint`, `typecheck`, `build`, Pint, `git diff --check` | PASS |
| Ciclo de regresión entre roles: evento, inscripción, venta, pago, concesión, producción, inventario, entrega, préstamo, devolución, daño, cambio de fecha y cancelación | PASS en Chrome |
| Pantallas afectadas a 390, 768 y 1366 px, claro y oscuro: desborde y errores | PASS |
| Teléfono físico, lector de pantalla, 200 %, navegador habitual, actualización PWA y aceptación humana | NOT TESTED |

`scripts/taller-aceptacion.ps1` espera hasta 60 segundos a que cada proceso escuche y avisa cuando la API ya estaba en marcha, porque conserva los indicadores con los que se inició. Probados el arranque en frío y ese aviso.

## Entregar, recibir y Bodega (ME-TAL-UX-03)

Partida `8b01492`. Sin migraciones ni dependencias nuevas. Los envíos se hicieron en una copia aislada con MySQL temporal, datos ficticios y el mismo `dist`; la base de revisión (3391) no se tocó. Chrome visible, dirigido por CDP: exploración asistida y emulación, no aceptación humana.

### Hallazgos

| Hallazgo | Corrección | Resultado |
| --- | --- | --- |
| El lugar y la cantidad compartían fila y se desalineaban. Sin conteo inicial, el paso quedaba sin botón | El lugar va en su propia línea y se cuenta en el mismo paso | PASS |
| Tres contadores en fila se desalineaban 12 px cuando uno llevaba ayuda | El contador alinea su contenido arriba | PASS |
| Con una red lenta, un segundo registro inmediato llevaba la revisión anterior y se rechazaba como si otra persona hubiera cambiado el trabajo | El formulario espera los datos nuevos, con un tope de 5 segundos | PASS |

### Verificación

| Prueba | Resultado |
| --- | --- |
| Suites MySQL de Taller: Inventario 14/653, InventarioConcurrencia 1/88, Fundación 8/170, Producción 8/463, ProducciónConcurrencia 1/49, ConcesiónConcurrencia 1/91 | PASS |
| Entrega en un paso: éxito, fallo a mitad sin rastro, doble envío, sin permiso, sin existencias, sin contar, personalizada y prestada | PASS, dentro de las suites anteriores |
| `node --test tests/taller-pendientes.mjs` (6), `npm run lint`, `typecheck`, `build`, Pint, `git diff --check` | PASS |
| `IdentidadSinExposicionTest` | FAIL heredado: las mismas cinco rutas ajenas a Taller. La ruta nueva quedó aprobada |
| 17 recorridos con envío de formularios, a 390, 768 y 1366 px, claro y oscuro: desborde, alineación, ancho, jerga y consola | PASS, 102 de 102 |
| Doble toque, respuesta perdida con recarga y recuperación, foco inicial en «Cancelar» | PASS en Chrome |
| Cancelar un evento: aviso en Administración y después en Hoy, en el trabajo y en la ceremonia | PASS |
| Graduando e Institución: portal sin prendas y API con 403 | PASS |
| «Reducir movimiento» en Bodega | PASS |
| Teléfono físico, lector de pantalla, 200 %, actualización PWA y aceptación humana | NOT TESTED |

## Cierre de Taller (ME-TAL-CIERRE)

Partida `0b02dc1`. Sin migraciones, dependencias, permisos ni reglas nuevas. No cambia PHP de producto, solo pruebas. Los formularios se enviaron en una copia aislada con cuatro instancias MySQL temporales y datos ficticios; la base de revisión (3391) no se tocó. Chrome visible, dirigido por CDP: exploración asistida y emulación, no aceptación humana.

### Hallazgos

| Hallazgo | Corrección | Resultado |
| --- | --- | --- |
| El «0» de ejemplo de los contadores parecía escrito | Muestra «Vacío» | PASS |
| Los campos vacíos del primer conteo se anotaban en cero sin decirlo | La confirmación los nombra uno por uno | PASS |
| El aviso de éxito mostraba `MI-…` y repetía la pantalla | Dice qué, cuántas y para quién; el comprobante queda en Historial | PASS |
| En celular el aviso tapaba botones y campos | Franja bajo la cabecera que empuja el contenido | PASS |
| Los errores del servidor en Bodega mostraban solo la primera letra | Se muestra el texto completo | PASS |
| «Revisa los datos marcados» sin ningún dato marcado | Se muestra el motivo | PASS |
| El error seguía en rojo después de corregir el dato | Se retira al escribir | PASS |
| Tras «Comprobar resultado» con éxito quedaba «Sin respuesta del servidor» | Se retira el error anterior | PASS |
| En celular el motivo de un envío sin respuesta quedaba bajo el borde | Se lleva a la vista | PASS |
| Hoy y la supervisión mostraban tarjetas iguales cuando una ceremonia pide la misma prenda varias veces | Se muestra para qué es cada pedido | PASS |
| «Recibir» desde la ceremonia bajaba a la lista de todos los préstamos | Abre el formulario del préstamo cuando es uno solo | PASS |
| Un préstamo repartido en dos filas parecía incompleto | Se aclara cuántas están en la otra fila | PASS |
| En Acceso de Taller, un fallo al retirar dejaba a la vista el éxito anterior | Se muestra el fallo | PASS |
| La ayuda del código decía «No se puede repetir», pero se admite si cambia «Cuál es» | Se corrige la ayuda | PASS |
| Textos con doble negación, «Quedan 1», un ejemplo cortado y «Cerrar sin guardar» con un signo «+» | Corregidos | PASS |
| El graduando veía buscador y filtros de graduandos | Sin vinculación, el estado de la cuenta y qué sigue; con vinculación, lo suyo | PASS |

### Pruebas que fallaban

En los cuatro casos fallaba la prueba, no el producto.

| Prueba | Causa | Cambio |
| --- | --- | --- |
| `FinanzasTest` (2) | Clonaba ventas con el mismo folio, que ahora es único | Cada venta clonada reserva su folio |
| `ProgramacionInstitucionalTest` (1) | Usaba una fecha fija que ya pasó | La fecha se calcula desde hoy |
| `IdentidadSinExposicionTest` (1) | Cinco rutas autenticadas no estaban en la lista revisada | Cada una quedó justificada en la prueba y además se exige 401 sin sesión |

### Verificación

| Prueba | Resultado |
| --- | --- |
| 38 clases MySQL, incluidas 11 de concurrencia, repartidas en cuatro instancias temporales | PASS |
| Suite Feature: 18 pruebas | PASS |
| Un graduando solo consulta sus registros: sin vínculo, vinculado y con vínculo anulado | PASS, prueba nueva en `VinculacionGraduandosTest` |
| `node --test tests/taller-pendientes.mjs` (7), `npm run lint`, `typecheck`, `build`, Pint en los archivos cambiados, `git diff --check` | PASS |
| Pint en todo el repositorio | FAIL heredado y ajeno a Taller: formato de `PrepararAdministradorPrincipal.php` y `soporte-admin-core.php`, sin cambios aquí |
| Pantallas de Taller, Administración de Taller y portales de Graduando a 390, 768 y 1366 px, claro y oscuro: desborde, objetivos, textos y consola | PASS |
| Formularios enviados: Hacer, prendas con nombre, agregar y decidir, entregar a grupo y a persona, prestar, recibir, contar, llegadas, material, daños, diferencias, prenda nueva, ubicaciones y accesos | PASS a 390 px. A 768 y 1366 px, una selección que recorre de la prenda nueva a la devolución |
| Doble toque, sin conexión, respuesta perdida, servidor caído con recarga y choque entre dos ventanas | PASS |
| Teléfono físico, lector de pantalla, 200 %, actualización PWA y aceptación humana | NOT TESTED |
