# ME-TAL-F1 · Fundación de Taller

Checkpoint de partida `bb18e2ce2f681e0a504b8b14de68e3f9d6b699f6` en `feat/inventario-base`. El código recorrido en navegador es `13a3bf57d564f289f6adc35a7c7a91e7606087a8`. Esta nota no cambia el comportamiento. `develop` permaneció en `c933405ddb1ae3839bbf7bb5fa56c8159551282a` y `main` en `ba611a5fcef26381cd71b1a02d556eb76bb5b507`. [PR #32](https://github.com/MaickR/master-express-app/pull/32) seguía fusionado. No se modificaron esas ramas.

## Arquitectura

Taller reutiliza cuentas, sesión, perfil, bienvenida, programación e inscripciones. La concesión nueva es `concesiones_taller`: cuenta, ceremonia, vigencia, autor y revocación. La marca vigente es única por cuenta y ceremonia. Al revocar, la fila permanece como historial.

Lecturas de Taller: `GET /api/taller/panel`, `/ceremonias`, `/ceremonias/{id}` e `/inscritos`. Escrituras de Administración: `GET/POST /api/administracion/taller/cuentas|ceremonias|concesiones` y `POST .../revocacion`. Las búsquedas administrativas exigen al menos dos caracteres y paginan en el servidor. El ámbito de Taller no revela ceremonias no concedidas.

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

API `http://127.0.0.1:8011`, aplicación `http://127.0.0.1:5191`, MySQL `127.0.0.1:3391`, esquema persistente `masterexpress_taller_f1`. Las contraseñas sintéticas están en `D:\Codex-QA\ME-TAL-F1\cuentas.txt`, fuera de Git. La cuenta `qa.taller.propietario@example.invalid` queda reservada para el primer ingreso y no se usó. El puerto 3328 no se migró ni se sembró.

## Límites

No hay producción, catálogo físico, existencias ni entregas. La pregunta 33 no cubre ubicaciones ni ausencias. La pregunta 39 no autoriza un discriminador personal. La aceptación humana y los dispositivos físicos siguen pendientes.

## Cierre ME-TAL-F1-GATE

| Gate | Resultado | Evidencia |
| --- | --- | --- |
| GATE-01 revocación en pantalla | PASS | El listado conservaba nombres tras un 404. Ahora `datosAutorizados` los retira. En el build servido, a los 33 s desaparecieron «Ana Ruiz» y el conteo, y quedó el aviso de autorización. Un fallo de red conserva la consulta anterior. |
| GATE-02 homónimos | PASS | La clave se calcula en PHP, sin collation ni separador `|`. Mayúsculas, acentos, espacios y programas vacíos se probaron en `TallerFundacionTest`. |
| GATE-03 concurrencia | PASS | `ConcesionTallerConcurrenciaTest`: dos procesos, una sola vigencia, doble revocación y cuenta suspendida sin escritura. |
| GATE-04 alta por interfaz | REUSED | El alta de Incorporación posterior y el primer ingreso de Helena se hicieron en F1 por la interfaz. Esta compuerta no repitió el alta de otra cuenta. La cuenta reservada no se usó. |
| GATE-05 siete roles | PASS parcial | Administración y Taller en el build servido. Los demás roles siguen con destino propio y la prueba negativa de API. No hay ventas en la base sintética: 0 ventas y 0 abonos antes y después. |
| GATE-06 visual | PASS parcial | Panel, detalle y acceso en el build. 320 px ya medido en F1. No se recorrió cada ancho de 320 a 1920 en esta compuerta. |
| GATE-07 versión servida | PASS | HTML de `http://127.0.0.1:5191/` ejecuta `/assets/index-vood73nS.js`. API en 8011. `sw.js` incluye `/taller`. |
| GATE-08 credenciales | PASS | `scripts/taller-aceptacion.ps1 -Proteger` guardó DPAPI y borró `cuentas.txt` tras comprobar la lectura. |
| GATE-09 documentación | PASS | Lecciones en ME-LESSONS. Rutas de este documento coinciden con `routes/api.php`. |

Pint heredado y ausencia de CI siguen abiertos. Lector de pantalla, teléfono físico y aceptación humana siguen pendientes.
