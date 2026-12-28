# ME-TAL-F1 · Fundación de Taller

Checkpoint de partida `bb18e2ce2f681e0a504b8b14de68e3f9d6b699f6` en `feat/inventario-base`. El código recorrido en navegador es `13a3bf57d564f289f6adc35a7c7a91e7606087a8`. Esta nota no cambia el comportamiento. `develop` permaneció en `c933405ddb1ae3839bbf7bb5fa56c8159551282a` y `main` en `ba611a5fcef26381cd71b1a02d556eb76bb5b507`. [PR #32](https://github.com/MaickR/master-express-app/pull/32) seguía fusionado. No se modificaron esas ramas.

## Arquitectura

Taller reutiliza cuentas, sesión, perfil, bienvenida, programación e inscripciones. La concesión nueva es `concesiones_taller`: cuenta, ceremonia, vigencia, autor y revocación. La marca vigente es única por cuenta y ceremonia. Al revocar, la fila permanece como historial.

Lecturas de Taller: `GET /api/taller/panel`, `/api/taller/ceremonias`, `/api/taller/ceremonias/{ceremonia}`, `/api/taller/ceremonias/{ceremonia}/inscritos` y `/api/taller/ceremonias/{ceremonia}/inscritos/{registro}`. Escrituras de Administración: `GET /api/administracion/taller/cuentas`, `GET /api/administracion/taller/ceremonias`, `GET /api/administracion/taller/concesiones`, `POST /api/administracion/taller/concesiones` y `POST /api/administracion/taller/concesiones/{concesion}/revocacion`. Las contraseñas de revisión se copian con `scripts/taller-aceptacion.ps1 -Cuenta`, desde DPAPI. `cuentas.txt` ya no es la fuente. Las búsquedas administrativas exigen al menos dos caracteres y paginan en el servidor. El ámbito de Taller no revela ceremonias no concedidas.

La sesión solo incluye `inventario` si el cliente envía `X-ME-Contrato: taller` y la cuenta tiene el rol habilitado. Una cuenta exclusiva de Taller en un cliente anterior recibe 403 sin cerrar la sesión de un cliente vigente. Los demás roles no ganan permisos.

## Matriz focalizada

PASS es prueba nueva de esta fase, salvo donde se indica REUSED. La aceptación humana del propietario queda pendiente. Producción física de F2 y F3 queda DEFERRED.

| ID | Resultado | Evidencia |
| --- | --- | --- |
| TAL-01 identidad y sesión | PASS técnico | `TallerFundacionTest`: cliente anterior y vigente, login, suspensión, revocación, guía, multirrol administrador. Navegador: panel con el rótulo Taller, segundo ingreso sin repetir la bienvenida. |
| TAL-02 jornada F1 | PASS parcial | Recorrido de panel, búsqueda, detalle, perfil y regreso en Chrome. 320 px con texto ampliado sin desborde medido. Temas del sistema. Lector de pantalla y dispositivos físicos NOT TESTED. |
| TAL-03 agenda y homónimos, parte F1 | PASS técnico | Búsqueda de Persona 25 fuera de la primera página. Ana Ruiz distinguible por programa. Luis Gómez indistinguible, sin documento ni UUID, vínculo individual diferido. |
| TAL-04 a TAL-09 y TAL-11 | DEFERRED | Producción, existencias y custodia no están implementadas ni mostradas. |
| TAL-10 circuito, parte F1 | PASS técnico | Administración inscribió por el flujo vigente a Incorporación posterior. SQL y el panel de Taller pasaron de 42 a 43 inscritos efectivos, con 1 provisional aparte. La ceremonia ajena respondió 404. |
| TAL-12 PWA | REUSED / NOT TESTED en dispositivo | No hay almacenamiento privado nuevo de Taller. Los borradores de Vendedor no se modificaron. La actualización de un build de producción en una pestaña con formulario abierto queda NOT TESTED porque F1 no tiene escrituras de Taller. |
| INV-01 y destino | PASS técnico | Cuenta Taller llega al panel y vuelve desde Mi perfil conservando ceremonia, búsqueda e inscrito. |
| INV-02 ámbito | PASS técnico | Sin concesión el panel informa ámbito vacío. Tras revocación, el detalle responde 404. |
| Conteo INV-04, solo inscritos | PASS | 42 efectivos, 1 provisional y estimación 45 no se tratan como estolas. El alta tardía deja 43 efectivos. SQL independiente coincidió. |
| Resto INV y S de producción | DEFERRED | Se conservan los identificadores. No se marcan PASS. |

## Pruebas

`php vendor/bin/phpunit --configuration phpunit.xml tests/MySql/TallerFundacionTest.php` en MySQL 8.4 aislado, puerto 3391, esquema `masterexpress_control_test`: **PASS**, 6 pruebas, 139 aserciones.

`npx eslint apps/web/src/features/taller --quiet`: **PASS**. `npm run typecheck`: **PASS**. Pint sobre los archivos PHP de esta fase: **PASS**. El FAIL heredado de Pint en `PrepararAdministradorPrincipal.php` y `tests/soporte-admin-core.php`, y la ausencia de CI, se conservan.

## Entorno de revisión

API `http://127.0.0.1:8011`, aplicación `http://127.0.0.1:5191`, MySQL `127.0.0.1:3391`, esquema persistente `masterexpress_taller_f1`. Las contraseñas sintéticas se leen con `scripts/taller-aceptacion.ps1 -Cuenta`, desde DPAPI. `cuentas.txt` no es la fuente. La cuenta `qa.taller.propietario@example.invalid` queda reservada para el primer ingreso y no se usó. El puerto 3328 no se migró ni se sembró.

## Límites

No hay producción, catálogo físico, existencias ni entregas. La pregunta 33 no cubre ubicaciones ni ausencias. La pregunta 39 no autoriza un discriminador personal. La aceptación humana y los dispositivos físicos siguen pendientes.

## Cierre ME-TAL-F1-GATE

| Gate | Resultado | Evidencia |
| --- | --- | --- |
| GATE-01 revocación en pantalla | PASS | El listado conservaba nombres tras un 404. Ahora `datosAutorizados` los retira. En el build servido, a los 33 s desaparecieron «Ana Ruiz» y el conteo, y quedó el aviso de autorización. Un fallo de red conserva la consulta anterior. |
| GATE-02 homónimos | PASS | `ClaveDeInscripcion` pliega igual con y sin `Normalizer`. El par nombre/programa lleva la longitud de cada parte, así un separador dentro del nombre no une dos inscripciones. |
| GATE-03 concurrencia | PASS | Una revocación sin identificador termina en `accion-invalida` y no concede. Las carreras imprimen `accion:conceder` o `accion:revocar`. Hay concesión contra revocación, doble revocación y HTTP. Los conteos filtran cuenta y ceremonia. Un interbloqueo 1213 se reintenta una vez. |
| GATE-04 alta por interfaz | PASS parcial | Administración creó `qa.taller.puerta@example.invalid` con rol Taller y contraseña temporal generada. El primer ingreso exigió el cambio y continuó en `/taller` con la bienvenida. No se repitió aquí el identificador sin buzón, la prueba vencida, la suspensión ni el cambio de rol. La cuenta reservada no se usó. |
| GATE-05 siete roles | PASS parcial | Administración y la cuenta nueva de Taller se recorrieron en el build. Vendedor, Finanzas, Colaborador, Graduando e Institución no se volvieron a abrir en esta compuerta. No hay venta de control: no se declara integridad de importes. |
| GATE-06 visual | PASS parcial | El panel vacío no desbordó a 320 px con texto al 200 %, ni a 768 px ni a 1920 px. Botones medidos a 44 px. No se recorrieron 390, 820, 1024 y 1440 ni los tres temas en esta compuerta. |
| GATE-07 versión servida | PASS | HTML de `http://127.0.0.1:5191/` ejecuta `/assets/index-vood73nS.js`. API en 8011. `sw.js` incluye `/taller`. |
| GATE-08 credenciales | PASS | `scripts/taller-aceptacion.ps1 -Proteger` guardó DPAPI y borró `cuentas.txt` tras comprobar la lectura. |
| GATE-09 documentación | PASS | Lecciones en ME-LESSONS. Rutas de este documento coinciden con `routes/api.php`. |

Pint heredado y ausencia de CI siguen abiertos. Lector de pantalla, teléfono físico y aceptación humana siguen pendientes.

## Cierre ME-TAL-F1-CLOSE

Checkpoint de partida `91856eb6f9a8e2c190aa5c09d7f1b69952b7e89e`. El build servido en `http://127.0.0.1:5191/` ejecuta `/assets/index-Bmuvj1Dj.js`. La API responde en `http://127.0.0.1:8011/` y `sw.js` incluye `/taller`. `main` y `develop` no se modificaron.

| Requisito | Resultado | Evidencia |
| --- | --- | --- |
| CLOSE-01 preflight | PASS | HEAD, remoto y worktree único coincidían con el checkpoint. Árbol limpio. |
| CLOSE-02 y CLOSE-03 icono | PASS | La ayuda queda en la última palabra del título. El botón visible mide 24 px y la superficie `::before` mide 44 px. |
| CLOSE-04 encabezados | PASS en emulación | 320, 390, 768, 820, 1024, 1280, 1440 y 1920. Claro y el tema oscuro del sistema. Texto al 200 % en 390 px. El botón «Registro de actividad» desborda a 200 % por su propio nowrap; no lo provoca el icono. |
| CLOSE-05 identidad | PASS | Cuenta `qa.taller.cierre@example.invalid`, sin buzón, primer ingreso, sin recuperación por correo, prueba vencida, confirmación separada, suspensión con sesión retirada, rol Taller retirado y restituido. La reservada no se usó. |
| CLOSE-06 siete roles | PASS | Administración, Taller, Vendedor, Finanzas, Colaborador, Graduando e Institución ingresaron en el build y abrieron su destino con menú de cuenta. |
| CLOSE-07 venta de control | PASS | Venta `4e467381-1d5c-4566-b0a9-f6f3448a5690`, 180000 COP, una línea y un abono de 50000 sin confirmar. Vendedor, Finanzas y Administración devolvieron las mismas cifras. SQL independiente coincidió después de los demás recorridos. |
| CLOSE-08 concurrencia | PASS | Cada respuesta HTTP se afirma por proceso. Suspensión y retirada de rol compiten con la concesión y no crean otra. En React, al revocar desaparecieron Ana Ruiz y Luis Gómez; al volver, la ceremonia ya no estaba. La concesión se restituyó. |
| CLOSE-09 interfaz de Taller | PASS parcial | Panel, ceremonias, graduandos y acceso de Administración. Búsqueda y paginación del listado de cuentas. Producción e inventario físico no aparecen. Lector de pantalla y teléfono físico NOT TESTED. |
| CLOSE-10 versión | PASS parcial | HTML y bundle vigentes. La pestaña anterior al build no pudo contrastarse: el preview previo no estaba en ejecución. |
| CLOSE-11 documentación | PASS | DESIGN, ME-QA-PROTOCOL, ME-LESSONS y esta nota. |
| CLOSE-12 salida | PASS | `tsc` y ESLint de los archivos tocados, `ConcesionTallerConcurrenciaTest` con 91 aserciones, Pint de esa prueba y `git diff --check`. |

La cuenta reservada del propietario sigue sin consumir. No se inició Producción, Inventario físico ni ME-TAL-F2.
