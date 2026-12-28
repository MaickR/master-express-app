# ME-TAL-F2 · Producción de Taller

Checkpoint de partida `2ac7c60dd53511bc8498bb30f1b316d95ced50f4` en `feat/inventario-base`. `develop` permaneció en `c933405ddb1ae3839bbf7bb5fa56c8159551282a` y `main` en `ba611a5fcef26381cd71b1a02d556eb76bb5b507`. No se abrió PR ni se desplegó.

## Qué hace

Taller confirma qué prendas preparar, abre un trabajo una sola vez y registra cuántas quedan por hacer, en elaboración o listas. La persona abre Producción, elige el trabajo y registra solo las unidades que acaba de terminar. Administración lee la misma proyección y no escribe en ella.

Una prenda lista no está entregada y no entra al inventario. Una inscripción, una estimación o una venta no crean prendas. El faltante de material, antes de F3, es un aviso manual.

## Arquitectura

Se reutilizan cuenta, sesión, rol `inventario`, concesión por ceremonia, institución, sede, evento, ceremonia, inscripción y graduando. No hay registros paralelos de personas ni de ceremonias.

Tablas nuevas: `articulos_taller`, `necesidades_preparacion`, `renglones_preparacion`, `cubiertas_preparacion`, `capacidades_preparacion`, `jornadas_preparacion`, `capacidades_renglon`, `avisos_preparacion`, `revisiones_preparacion`, `operaciones_taller` y `movimientos_produccion`.

Invariante: por hacer + en elaboración + listas = cantidad confirmada. Cada unidad ocupa un estado. La cobertura individual reparte esa cantidad. El saldo colectivo es la diferencia. La suma individual no puede superarla.

Transiciones: por hacer → en elaboración; en elaboración → lista. Lista vuelve a en elaboración solo con causa de retrabajo, o a por hacer solo con causa de reposición. Listo no sale de por hacer.

La escritura corre en una transacción. Dentro se bloquean la cuenta, el renglón y la concesión, se revalida el rol y se resuelve la intención. La misma intención y el mismo contenido devuelven la constancia. Otro contenido con esa intención responde 409. Una revisión vieja responde 409 y no pisa el trabajo. No hay reintento automático.

La capacidad es un equipo, una unidad compatible y jornadas declaradas. Si dos trabajos comparten el equipo, las jornadas se reparten por plazo y, si empatan, por fecha de ceremonia e identificador. Si falta plazo o capacidad, el texto es «Sin estimación». No se infiere rendimiento ni se usan 7, 3 y 2 días como política.

## Permisos

Taller solo ve y escribe las ceremonias concedidas. Sin concesión, el recurso responde 404. Vendedor, Finanzas, Colaborador, Graduando e Institución no ganan producción. Administración consulta `GET /api/administracion/taller/produccion` y no puede registrar avance. Tener Taller no abre dinero ni datos de contacto.

## Decisiones provisionales

No están aprobadas por Ernesto. Quedan abiertas las preguntas 22, 33, 34, 36, 39 y 40. F2 no proyecta la venta como prenda, no elige un homónimo indistinguible, no pide medidas corporales y no calcula capacidad si no hay plazo y jornadas declaradas. El responsable es una cuenta Taller activa con la misma ceremonia.

## Evidencia

| Prueba | Resultado |
| --- | --- |
| `TallerProduccionTest` en MySQL `masterexpress_control_test`, puerto 3391 | PASS. 2 pruebas, 168 aserciones. Caso 42 → 35/42, exceso de 7 rechazado, intención repetida, contenido distinto, revisión vieja, alta que no convierte 42 en 44, capacidad compartida, aviso manual y venta de control intacta. |
| `TallerProduccionConcurrenciaTest` | PASS. 49 aserciones. Dos procesos, uno 200 y otro 409, una sola escritura. La misma intención devuelve la misma constancia. Revocación 404. Suspensión 403. |
| `TallerFundacionTest` | PASS. 8 pruebas, 170 aserciones. |
| ESLint de Taller, panel de Administración y cuentas; `tsc` | PASS. |
| Pint de los archivos de esta fase | PASS. El FAIL heredado de `PrepararAdministradorPrincipal.php` y `tests/soporte-admin-core.php` sigue fuera de esta fase. |
| Navegador en `http://127.0.0.1:5191/`, cuenta Helena, compilación `/assets/index-2cTKzPzs.js` | PASS del recorrido. Se registraron 5 estolas colectivas y la pantalla quedó en 35/42, colectivo 34/1/3 e individual 1/2/1. Después se revirtió esa escritura para dejar el caso listo en 30/42. |
| Vistas 1440, 768 y 390 | Inspeccionadas. El estado corto se lee. No se midieron las ocho anchuras ni el texto al 200 % en esta fase. |
| Lector de pantalla y teléfono físico | NOT TESTED. |
| Pestaña con una compilación anterior durante una escritura | NOT TESTED. El vigilante de F1 espera si hay un formulario sucio o `data-operacion=activa`. No se publicó una segunda compilación con una pestaña retenida. |

## Entorno de aceptación

Sigue en MySQL `127.0.0.1:3391`, esquema `masterexpress_taller_f1`. API `http://127.0.0.1:8011`. Aplicación `http://127.0.0.1:5191`. La contraseña se copia con `scripts/taller-aceptacion.ps1 -Cuenta` y no se guarda en Git. La cuenta `qa.taller.propietario@example.invalid` no se usó.

El caso Instituto Horizonte, ceremonia del 17 de abril de 2027, queda en 42 confirmadas, 30 listas, 8 en elaboración y 4 por hacer. Plazo 16 de abril de 2027. Capacidad de 5 por jornada los días 14 y 15 de abril de 2027. Para repetir el arranque: `scripts/taller-aceptacion.ps1 -Iniciar` y, si faltara el caso, `php artisan taller:preparar-produccion` con la base `masterexpress_taller_f1`.

## Cierre ME-TAL-F2-CLOSE

Se completaron los recorridos que la API ya tenía y la pantalla no ofrecía: iniciar elaboración, asignar graduandos, resolver una necesidad por definir, activar o desactivar un artículo, reconocer un cambio, retrabajo, reposición, cerrar un aviso y usar un recurso ya declarado. La capacidad compartida se prueba por el contrato HTTP, sin insertar el vínculo en SQL. Una instalación desde cero aplicó 30 migraciones y creó `articulos_taller`; el esquema temporal se eliminó.

La compilación servida es `/assets/index-DSneLkPj.js`. En el navegador, sobre la ceremonia de la mañana y sin tocar las 42 estolas, se pasó una necesidad de Por definir a Confirmado y luego de Por hacer a En elaboración.

## Cierre ME-TAL-F2-GATE

El avance opera el ámbito que tiene unidades: solo colectivo, solo individual o ambos. Si no hay cantidad elegible, no se ofrece la escritura. Corregir una necesidad confirmada o pendiente no borra responsable, plazo, artículo ni especificación cuando esos campos no vienen en la solicitud. La variante se conserva por `articulo_id`. El trabajo ya movido guarda la especificación anterior.

Un 404, un corte de red o un 5xx no se presentan como prueba de que la escritura no quedó. La misma intención y la misma ruta siguen disponibles aunque el formulario se oculte. Si la autorización se retira, la pantalla deja de mostrar el trabajo. La búsqueda de artículos y de graduandos pagina en el servidor. El catálogo de artículos también.

La actualización desde el esquema anterior a F2 se hizo en `masterexpress_f2_upgrade`: se conservó `f1.conserva@example.invalid`, apareció `articulos_taller` y quedaron 30 migraciones. Esa base se eliminó. No se usó la base de aceptación para simular la migración.

## Límites

No hay existencias, consumo, reservas, préstamos, entregas, compras ni costos. F3 y F4 no se iniciaron. El botón «Registro de actividad» de Cuentas internas puede partir línea cuando el texto no cabe; el cambio es solo de ese botón. La aceptación humana del propietario y de una persona adulta mayor no está hecha.
