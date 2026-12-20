# ME-TAL-F3 · Inventario físico de Taller

Checkpoint de partida `11caf94b3bfca10c5854c9b42a9a5bee2d9ccb4a` en `feat/inventario-base`, igual a `origin/feat/inventario-base`. `main` y `develop` no se modifican. No se abre PR ni se despliega.

## Matriz de requisitos

Estados: PASS, FAIL, BLOCKED, NOT TESTED, DEFERRED y LIMITACIÓN ACEPTADA. Una implementación sin prueba queda NOT TESTED. Un PASS de API no acredita la interfaz.

| ID | Requisito | Implementación | Prueba | Resultado | Evidencia |
| --- | --- | --- | --- | --- | --- |
| F30-01 | Ningún error local deja ocupado el formulario | `useEscritura` en `escritura-taller.jsx`: el bloqueo por operación incierta no marca ocupado; `enCurso` se limpia en `finally`; la revalidación posterior no mantiene «Guardando…»; una intención resuelta nunca se reutiliza | Navegador `f30.mjs`, `f30b.mjs` | PASS | Respuesta perdida después del commit (interceptada en CDP), aviso de bloqueo con el botón disponible, «Comprobar resultado», formulario liberado sin recargar y operación distinta registrada en el mismo formulario. Defectos hallados y corregidos durante la prueba: acciones inciertas visibles mientras se enviaba, «Guardando…» durante la revalidación e intención reutilizada tras comprobar. |
| F30-02 | Remontar reutiliza ruta, intención y contenido inciertos en todos los destinos; sin constancias ajenas; aislamiento de cuenta | Memoria de pestaña por cuenta y destino para todos los `useEscritura`; aviso global `PendientesDeComprobar`; la constancia anterior se retira al editar | Navegador `f30.mjs`, `f30b.mjs` | PASS | Desmontar y volver a la ceremonia conserva la misma operación; repetir devuelve la constancia original (revisión +1, una sola escritura); Rosa no ve la operación de Helena en la misma pestaña; Helena la recupera al volver a entrar sin recargar; tras revocar, comprobar y repetir no escriben ni descartan; al volver a autorizar se recupera la constancia. Una recarga completa pierde la memoria de pestaña: la constancia sigue en el servidor y el historial la muestra (limitación documentada). |
| F30-03 | Cantidad inválida en la corrección no se omite; la revalidación conserva la edición | `validarCantidad` y `Necesidad` con estado controlado, revisión base y aviso «Esta necesidad cambió mientras la editabas» | Navegador `f30.mjs` | PASS | Vacío, 0, −3, 2.5, 1e3, «cuatro», 100001 y 04 muestran el error junto al campo (`aria-invalid`, `aria-describedby`) y no envían nada; una revisión nueva del servidor conserva el 6 escrito; guardar sobre la revisión vieja devuelve 409 y la edición sigue. Menor que el trabajo ya repartido: mensaje local y 422 del servidor. |
| F30-04 | Trabajo mixto coteja React, API y SQL; 42 estolas preservadas | Historial de producción con confirmaciones, asignaciones, correcciones y cambios de características, y avances marcados como del grupo o de graduandos | SQL, API y navegador `f30c.mjs` | PASS | Renglón mixto: 4 confirmadas = 0 + 3 + 1, colectivo 0/2/1, individual 0/1/0, pendientes 3, en SQL, API y pantalla. La contradicción venía del historial, que solo mostraba avances: ahora dice «Se confirmaron 3», «Se asignó 1 a graduandos dentro de las confirmadas» y «Confirmadas de 3 a 4: Se corrige solo la cantidad». 42 estolas: 4/8/30, colectivo 3/6/29, individual 1/2/1, pendientes 12. |
| F30-05 | Pestaña antigua recibe la compilación vigente sin perder edición ni duplicar | `main.tsx`: vigilante independiente del Service Worker y del contexto seguro; ediciones detectadas por valor al enfocar; una sola recarga por compilación; aviso de versión pendiente | Dos compilaciones `f30d.mjs` | PASS | En `http://127.0.0.1:5191` el contexto es seguro y el worker controla la página, así que HTTP no era la causa en esta revisión. Con 9 escrito la pestaña A no recargó y mostró el aviso; al terminar la edición pasó una vez de `index-qd8idahD.js` a `index-DtHmM5KA.js`, que es el único bundle cargado; 0 recargas en 65 s y 0 escrituras. |
| F3A-01 | Navegación Panel Principal, Ceremonias, Producción, Inventario | Pendiente | Navegador | NOT TESTED | |
| F3A-02 | Inventario con Existencias, Movimientos y Ubicaciones | Pendiente | Navegador | NOT TESTED | |
| F3A-03 | Apartadas, entregadas, prestadas e incidencias desde la ceremonia y desde Inventario | Pendiente | Navegador | NOT TESTED | |
| F3A-04 | Reglas visuales, vocabulario, sin identificadores técnicos ni Actualizar | Pendiente | Capturas | NOT TESTED | |
| F3A-05 | Vacío, error, permiso insuficiente y desconexión comprensibles | Pendiente | Navegador | NOT TESTED | |
| F3A-06 | Catálogo único de F2 | Pendiente | Código y API | NOT TESTED | |
| F3B-01 | Apta, segregada, por inspeccionar, apartada, disponible y prestada separadas | Pendiente | PHPUnit | NOT TESTED | |
| F3B-02 | Disponible = apta − apartada en la ubicación | Pendiente | PHPUnit y SQL | NOT TESTED | |
| F3B-03 | Prestadas fuera no cuentan como existencias | Pendiente | PHPUnit | NOT TESTED | |
| F3B-04 | Solo piezas enteras; otra unidad sin contrato queda bloqueada | Pendiente | PHPUnit | NOT TESTED | |
| F3B-05 | Ubicaciones administrables desde Administración | Pendiente | Navegador y API | NOT TESTED | |
| F3B-06 | Concesión nominativa por ubicación; la ceremonia no la concede | Pendiente | PHPUnit | NOT TESTED | |
| F3B-07 | «Sin conteo inicial» distinto de cero verificado | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3B-08 | Conteo inicial completo y no duplicable | Pendiente | PHPUnit | NOT TESTED | |
| F3B-09 | Entrada de material | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3B-10 | Entrada explícita de prendas terminadas sin doble acreditación | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3B-11 | Consumo autorizado | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3B-12 | Reporte de daño o diferencia e inspección | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3B-13 | Movimiento con actor, fecha, referencia, artículo, ubicación, cantidad, unidad, condición, motivo y causa | Pendiente | PHPUnit | NOT TESTED | |
| F3B-14 | Movimiento, saldo, auditoría y constancia en una transacción | Pendiente | PHPUnit | NOT TESTED | |
| F3B-15 | Idempotencia por actor e intención con huella | Pendiente | PHPUnit | NOT TESTED | |
| F3B-16 | Bloqueo ordenado y permisos revalidados en la transacción | Pendiente | Procesos | NOT TESTED | |
| F3B-17 | Sin saldo negativo | Pendiente | PHPUnit | NOT TESTED | |
| F3B-18 | Revisión desactualizada responde 409 | Pendiente | PHPUnit | NOT TESTED | |
| F3B-19 | Constancia autorizada recuperable | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3B-20 | Historial inmutable; bajas, pérdidas y correcciones diferidas | Pendiente | Código y API | NOT TESTED | |
| F3C-01 | Apartar disponible, parcial y con faltante | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3C-02 | Sin apartados automáticos | Pendiente | PHPUnit | NOT TESTED | |
| F3C-03 | Dos ceremonias no usan la misma disponibilidad | Pendiente | Procesos | NOT TESTED | |
| F3C-04 | Liberar pendientes sin tocar lo entregado | Pendiente | PHPUnit | NOT TESTED | |
| F3C-05 | Entrega y préstamo distintos, sin doble descuento | Pendiente | PHPUnit | NOT TESTED | |
| F3C-06 | Préstamo crea custodia | Pendiente | PHPUnit | NOT TESTED | |
| F3C-07 | Prenda individual vinculada a la inscripción; sin homónimo indistinguible | Pendiente | PHPUnit | NOT TESTED | |
| F3C-08 | No exceder necesidad ni preparación | Pendiente | PHPUnit | NOT TESTED | |
| F3C-09 | Devolución parcial o completa por condición; exceso rechazado | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3C-10 | Custodia conservada tras cambio de fecha o cancelación | Pendiente | PHPUnit | NOT TESTED | |
| F3C-11 | Cancelación bloquea despachos y permite devoluciones | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3N-01 | 38 aptas, 30 apartadas, 8 disponibles, 12 por cubrir, 4 faltantes | Pendiente | React, API y SQL | NOT TESTED | |
| F3N-02 | Préstamo de 20: 18, 10, 8 y 20 | Pendiente | React, API y SQL | NOT TESTED | |
| F3N-03 | Devolución de 18: 35, 1, 36, 10, 25 y 2 | Pendiente | React, API y SQL | NOT TESTED | |
| F3N-04 | Repetir la devolución no incrementa | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3N-05 | Elaborada, entrada explícita y consumible con ciclos distintos | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3R-01 | Siete roles; Administración sin escritura física | Pendiente | PHPUnit y navegador | NOT TESTED | |
| F3R-02 | Venta 180.000 y abono 50.000 preservados | Pendiente | SQL y navegador | NOT TESTED | |
| F3R-03 | Graduando, Institución y Colaborador sin datos de inventario | Pendiente | HTTP y navegador | NOT TESTED | |
| F3R-04 | Sin reglas automáticas por venta o recaudo | Pendiente | Código y PHPUnit | NOT TESTED | |
| F3R-05 | 42 estolas: 30 listas, 8 en elaboración, 4 por hacer | Pendiente | SQL | NOT TESTED | |
| F3R-06 | Preguntas 22 y 33–40 y nuevas en el registro de Ernesto | Pendiente | Documento | NOT TESTED | |
| F3D-01 | Recorrido operativo de 14 pasos en navegador | Pendiente | Navegador | NOT TESTED | |
| F3D-02 | Carreras y pruebas de integridad MySQL en ambos órdenes | Pendiente | Procesos | NOT TESTED | |
| F3D-03 | Migración desde F2 y desde cero | Pendiente | MySQL | NOT TESTED | |
| F3D-04 | Matriz visual de ocho anchos y tres temas | Pendiente | Capturas | NOT TESTED | |
| F3D-05 | Texto al 200 %, teclado, foco, contraste y táctil | Pendiente | Navegador | NOT TESTED | |
| F3D-06 | Regresión de siete roles | Pendiente | Navegador | NOT TESTED | |
| F3D-07 | TypeScript, ESLint, build, Pint, MySQL y `git diff --check` | Pendiente | Comandos | NOT TESTED | |
| F3E-01 | Compilación servida en 5191 y ejecutada por el navegador | Pendiente | HTML y bundle | NOT TESTED | |
| F3E-02 | Datos sintéticos para el propietario; cuenta reservada sin usar | Pendiente | SQL | NOT TESTED | |
| F3E-03 | Fuentes canónicas y lecciones actualizadas | Pendiente | Documentos | NOT TESTED | |
| F3E-04 | Commits por bloque y push a `feat/inventario-base` | Pendiente | Git | NOT TESTED | |
| HUM-01 | Aceptación de la persona operadora real y del propietario | Fuera de esta intervención | Humana | NOT TESTED | |
| HUM-02 | Lector de pantalla y teléfono físico | Fuera de esta intervención | Física | NOT TESTED | |

## Hallazgos de F3.0

- **Contador de solicitudes compartido (heredado, corregido).** `throttle:60,1` y `throttle:30,1` sin prefijo usan en Laravel la misma clave por cuenta. Las consultas de Taller, que se renuevan cada 30 segundos y después de cada registro, consumían el cupo de escrituras: durante la prueba una corrección válida recibió 429. Cada grupo de Taller tiene ahora su prefijo (`taller-lectura`, `taller-consulta`, `taller-registro`, `taller-administracion`). Los demás módulos conservan su configuración; su contador compartido queda como hallazgo heredado fuera de Taller.
- **429 sin explicación (corregido).** El aviso decía «Revisa los datos». Ahora indica que no se guardó, cuánto esperar y que lo escrito sigue en el formulario.
- **Recuperación tras comprobar (corregido).** Después de «Comprobar resultado» el formulario conservaba la intención ya resuelta y la siguiente operación distinta recibía 409. Una intención resuelta, comprobada o descartada no se vuelve a usar.
- **Fragmento diferido de Finanzas (limitación heredada).** La compilación vacía `dist`. El único fragmento cargado a demanda es `libro-operativo`, de exportación de Finanzas y Reportes; su nombre solo cambia si cambia ese archivo. Taller no carga fragmentos diferidos.
