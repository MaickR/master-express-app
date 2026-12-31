# Taller y producción: diseño aprobado

El responsable aprobó el [boceto](taller-produccion-f0.html) el 31 de diciembre de 2026. El boceto manda en pantallas, textos y pasos. Este documento manda en datos, permisos y casos límite. Donde el código ya resuelva algo, se conserva.

## Qué estaba mal

- Administración no puede pedir prendas. Lo que marcó la institución y lo que se vendió en paquetes no llega a Taller.
- Taller no ve una ceremonia hasta que le dan permiso una por una.
- Hay que anotar «empecé» antes de «terminé».
- Las dañadas no se arreglan ni se dan de baja, una pérdida no se cierra y el conteo no se corrige.

## Qué se conserva

Las tablas y la forma de escribir de `ProduccionTaller` e `InventarioTaller`: una transacción por operación, `intencion` única por cuenta, revisión con 409 e historial que no se modifica. Las rutas actuales siguen funcionando con sus pruebas, aunque las pantallas nuevas no las usen. Cambian las pantallas y se agregan las operaciones que faltan.

## Datos

El pedido es la fila de `necesidades_preparacion` (una por ceremonia). Sus renglones son los de `renglones_preparacion`, uno por artículo. Las personas son `cubiertas_preparacion`. No se crean tablas paralelas.

Una migración nueva, posterior a `2026_12_31_000037` y reversible:

| Dónde | Qué |
| --- | --- |
| `necesidades_preparacion` | Revisión del pedido, quién lo envió y cuándo, cuándo cambió, qué revisión vio Taller y cómo eran fecha, hora, lugar y cancelación cuando la vio. Las filas existentes quedan vistas. |
| Alcance de Taller | Una fila por cuenta limitada. Sin fila, la cuenta ve todos los pedidos. |
| `custodias_taller` | Unidades perdidas. La restricción pasa a devueltas más perdidas menor o igual que prestadas. Toda suma de lo que falta por volver las descuenta. |
| `salidas_taller` | Nombre de quien recibe. |
| `movimientos_inventario` e `incidencias_taller` | Tipos nuevos: ajuste de conteo, arreglo, baja y pérdida. |
| Componentes de paquete | Qué prenda de Taller corresponde a cada componente. Lo define Administración. |

Una prenda con tallas es un mismo nombre con una variante por talla («Toga negra», «Talla M»). Al agregarla se eligen nombre, si se presta y vuelve, si la hace Taller o si llega hecha, las tallas y cuántas hay. Los códigos se generan solos.

## Acceso

- Una cuenta de Taller ve toda ceremonia que tenga pedido. Si está limitada, solo las que Administración eligió y las bodegas autorizadas.
- La regla vive en un solo lugar y la usan lecturas, escrituras y reintentos. Las concesiones actuales siguen valiendo para las cuentas limitadas.
- Al limitar una cuenta conserva las bodegas activas. Una bodega nueva se le autoriza también.
- Graduando e Institución no ven prendas ni su avance.
- Taller no ve teléfono, correo, documento ni precios.

## Pedido

- Se guarda completo, con la revisión del pedido. Nadie pierde el cambio de otra persona: 409 y se vuelve a mirar.
- **Por graduando:** una talla por persona en cada prenda. **Solo cantidades:** el total de cada talla. Los nombres se reparten dentro de la cantidad y no suman dos veces.
- Se propone, sin marcar solo, a quien compró un paquete con esa prenda. Una venta anulada (`ventas.anulada_en`) no cuenta. Si se anula después, Administración ve que esa persona ya no la tiene comprada y puede quitarla.
- Una inscripción provisional se muestra sin poder marcarla y dice que falta confirmar su registro.
- No se baja de lo que ya salió. Quien ya recibió su prenda no se quita ni cambia de talla.
- Si se bajan prendas que Taller ya terminó, las que sobran entran a la bodega y se dice cuántas. Un renglón retirado queda sin cantidad y conserva su historial.
- Taller ve «Llegó un pedido nuevo» o «Cambió el pedido» hasta tocar «Ver pedido». También se avisa si cambió fecha, hora o lugar, o si se canceló.
- Administración ve cuántos graduandos llegaron después del último cambio del pedido.
- «Falta pedir» muestra las próximas ceremonias en las que la institución pidió togas, birretes o estolas (`servicios` de la ceremonia; si es nulo, los del evento). Las que no pidieron prendas van aparte, y también se les puede armar pedido.

## Cuentas

Una sola función calcula lo que se muestra y lo que se deja hacer.

- Lista para la ceremonia: dos días antes. Se calcula con la fecha actual del evento; no se guarda.
- Una prenda que se presta está ocupada tres días antes y tres después de la ceremonia. Alcanzan las guardadas menos las de otros pedidos sin salir que choquen en esos días y se hayan enviado antes. Las prestadas a una ceremonia anterior cuentan si deben volver antes; una devolución atrasada no cuenta.
- Una prenda que se queda el graduando descuenta todo pedido anterior, sin importar la fecha.
- Las hechas en Taller avanzan con lo terminado. «Haciendo N por día» no cuenta domingos.
- El mismo número sale en Inicio, Producción, Ceremonia, Entregas, Bodega y Administración.

## Operaciones

| Operación | Regla |
| --- | --- |
| Anotar terminadas | Suma las recién hechas, sin pasar por «empezadas». Primero se reparten entre quienes tienen nombre. Si hay de esa prenda libres en la bodega, se pueden usar y no se cuentan dos veces. |
| Corregir terminadas | Fija el total. No baja de lo que ya salió. |
| Entregar | Una operación para toda la ceremonia: las prendas completas salen marcadas y las incompletas se pueden marcar por lo que haya. Exige quién recibe. O se guarda todo o nada. Debe responder bien con 300 graduandos: sin una operación por persona. |
| Recibir | «Volvieron todas y bien» en un toque. Si no, por talla: bien, dañadas y perdidas, hasta lo que falta. Se puede aunque la ceremonia se haya cancelado. |
| Resolver faltante | Suma las conseguidas a la bodega. |
| Bodega | Llegaron más, contar de nuevo, apartar dañadas, ya se arregló y dar de baja (en rojo). Contar exige la revisión de la existencia. Una prenda hecha en Taller no entra por «Llegaron más». Un material ofrece «Se usó». |
| Ceremonia cancelada | No se hace ni se entrega. Al darla por vista, lo terminado sin entregar pasa a la bodega. |

## Reglas provisionales

Van a [ME-PREGUNTAS-ERNESTO](ME-PREGUNTAS-ERNESTO.md) desde la 114, con la regla aplicada mientras responde: dos días antes, tres días ocupadas, lo vendido se propone y no se envía solo, y Taller ve todos los pedidos salvo que se limite.
