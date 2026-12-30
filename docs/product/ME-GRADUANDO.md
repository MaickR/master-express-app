# Plan del rol Graduando

Aprobado por el propietario el 29 de diciembre de 2026, con el boceto [graduando-f0.html](graduando-f0.html).

El graduando entra desde el celular y ve su ceremonia, su compra y sus fotos. Puede comprar, reportar un pago y descargar sus fotos digitales cuando el paquete está pagado. Nunca ve las prendas.

## Cambios del 29 de diciembre de 2026

El propietario cerró la primera parte con estas reglas. Donde el resto de este documento o el boceto digan otra cosa, valen estas.

- «Mi compra» se llama **Mis paquetes** y el menú es Inicio, Mis paquetes (Adquiridos, Ver paquetes, Mis pagos) y Mi cuenta (Correo y contraseña, Mis datos, Mi graduación).
- **Primer pago:** entre la mitad del total y el total. **Después:** solo el saldo completo. Si Finanzas ve menos, registra lo que llegó y el siguiente mínimo es lo que falta para la mitad.
- **Un paquete no se repite** por persona y ceremonia. Solo Administración autoriza otra copia, con motivo.
- **La foto o el PDF del comprobante es obligatorio** al avisar un pago.
- Administración ve los pagos avisados y sus comprobantes; solo Finanzas los confirma.
- El botón «Escribir por WhatsApp» sale cuando Administración guarda el número en Medios de pago. Lleva la referencia y el valor, y no reemplaza el aviso de pago.
- El folio es «Referencia para el banco» y va pequeño, debajo del nombre del paquete y la fecha.
- El correo se cambia con código al actual y luego al nuevo; la contraseña, con código al correo actual.

El detalle está en [Reglas de negocio](ME-BUSINESS-RULES.md#compra-y-pago).

## Cambios de la segunda parte

Mis fotos, envíos, Ayuda y sus correos ya están construidos. El propietario los encargó el 29 de diciembre de 2026 y cambió algunas reglas de este plan. Donde el resto diga otra cosa, valen estas.

- **Menú del graduando:** Inicio, Mis fotos, Mis paquetes, Mi cuenta y Ayuda. En Administración, el grupo Graduandos suma Fotos, Envíos y Mensajes.
- **Subida directa al almacén** con un enlace temporal. R2 no limita el tamaño desde el enlace, así que el servidor revisa el tipo real y los 25 MB antes de registrar la foto, y borra lo que quedó sin registrar.
- **La misma foto se guarda una vez** en toda la aplicación, aunque se asigne a varias personas. Se reconoce por su contenido, no por su nombre.
- **Lote:** varias carpetas nombradas con el documento se asignan solas. Las que no coinciden se listan. Nada se publica sin revisión.
- **Tres versiones:** liviana, muestra con marca de agua y original. A la original se le quitan ubicación, cámara, fecha y comentarios sin recomprimirla, y conserva la orientación.
- **Publicar** solo desde el día de la ceremonia y en compras que incluyen fotos digitales. Si la cantidad no coincide, o el paquete no la dice, pide confirmarlo. Avisa también si la foto se tomó otro día.
- **Retirar** pide motivo y cambia los archivos de lugar: los enlaces que ya se habían entregado dejan de servir al instante.
- **La descarga se abre una vez** y no se cierra después. Cada enlace se pide con permiso y dura cinco minutos.
- **Fotos impresas:** la persona elige «Enviar a mi dirección» o «Las recojo». Lo que se recoge pasa de Preparando a Entregado. No se cobra envío.
- **Aviso «Tus fotos están listas»:** uno al día como máximo. Si la persona no tiene cuenta, va al correo del listado. Si ya vio sus fotos, no se envía y Administración lo lee así.
- **Cambio de fecha, hora o lugar y cancelación:** correo a los graduandos con cuenta unida.
- **Límite diario del correo:** lo que no cabe sale después, sin perderse. Lo que falló aparece en Fotos > «No se pudo avisar», con «Volver a avisar».
- **Cambiar de ceremonia** conserva las fotos. Un registro con fotos no se puede quitar.

## Decisiones

El propietario decidió lo siguiente el 29 de diciembre de 2026.

| Tema | Decisión |
| --- | --- |
| Fotos | Se suben a la app, a cada graduando. Sin video ni reconocimiento de caras por ahora. |
| Qué fotos recibe | Las que incluye su paquete. Las digitales se descargan siempre, sin vencimiento. Las físicas piden dirección de envío. |
| Si debe dinero | Primero paga. La descarga se abre al completar el pago. |
| Compra y saldo | Los consulta, y también puede comprar o abonar con enlace o QR, sin integrar pasarelas, PSE ni llaves Bre-B. |
| Unir la cuenta | Automática si coinciden documento y correo. Lo demás lo confirma Administración. |
| Cuentas | Solo de graduandos. No hay cuentas de familiares. |
| Entrada | Correo y contraseña. |
| Interfaz | Al nivel de Institución o mejor. |

### También decidido: el propietario aceptó las tres recomendaciones

| Nº | Decisión | Recomendación | Por qué |
| --- | --- | --- | --- |
| 1 | Con saldo pendiente, ¿ve algo de sus fotos? | Una muestra pequeña con marca de agua, sin descarga | Ver que sus fotos existen anima a pagar. |
| 2 | ¿Qué puede comprar desde el portal? | Solo los paquetes que Administración marque «Se vende en el portal» | Una toga pedida la víspera no alcanza a salir de Taller. |
| 3 | Dos hermanos y un solo correo de la mamá | Cada graduando con su propio correo. El acudiente queda como contacto y autoriza si es menor. | Con el mismo correo no se sabría de quién es la cuenta. |

## Lo que ya existe y lo que falla

La base sirve y se conserva: registro con código al correo, ingreso, recuperación de contraseña, unión hecha por Administración con historial, y un portal con Inicio y Mi perfil. Al escribir este plan no existía nada de fotos ni de compras.

Leí el código de `feat/institucion` en `7219236`. Las 55 pruebas de graduandos, inscripciones y registro pasan en el servidor. Los dos recorridos de navegador del rol (`graduandos-chrome.mjs` y `registro-graduando.mjs`) no los corrí: exigen un montaje propio, y el primero solo abre el Chrome de Windows.

| Qué pasa hoy | Por qué importa | Cómo queda |
| --- | --- | --- |
| La ceremonia sale sin hora ni lugar. El servidor no se los envía al graduando. | Es lo primero que una familia busca. | Fecha, hora, lugar y sede, con botón «Cómo llegar» |
| El portal dice que Master Express busca su nombre y documento en el listado. Nadie lo hace: no hay cruce ni aviso. | La persona espera algo que no va a pasar. | «Buscar mi graduación» y una bandeja en Administración |
| Al unir, Administración ve solo nombre y correo de la cuenta, no el documento que la persona escribió. | Con dos nombres iguales puede unir a quien no es. | Documento de la cuenta y del listado, uno junto al otro |
| Al retirar un acceso, la app dice «Puedes unirla otra vez cuando haga falta». Al intentarlo, el servidor lo rechaza para siempre. | Un error de un clic deja a alguien sin cuenta. | Se puede volver a unir y el historial se conserva |
| Si el correo ya tiene cuenta, el registro no envía código y no dice nada. | La persona espera un correo que no llega. | Le llega «Ya tienes cuenta», con botón para entrar. En pantalla no se revela. |
| No puede cambiar su celular, su correo ni su contraseña desde el portal. | Solo tiene «Recuperar contraseña». | Mi perfil completo |
| Si dos graduandos del listado comparten correo, nadie lo avisa. | El segundo no puede registrarse y no entiende por qué. | Aviso «Correo repetido» en Administración, y se pide otro correo al segundo |
| El registro no pide aceptar el uso de datos ni si es menor de edad. | El [Decreto 1377 de 2013](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=53646+), artículo 12, pide que autorice el representante legal del menor. | Autorización con fecha y versión; si es menor, la da su acudiente |

## Cómo entra y se une a su graduación

Saber el nombre o el documento de alguien nunca basta para ver su información.

*Diagram: Solo se une sola si coinciden documento y correo (De la cuenta a la graduación · 3 pasos y 3 resultados)*

1\. Crea su cuenta · código al correo y contraseña\
2\. Busca su graduación · institución, ciudad y documento\
3\. La app compara · con los listados que ya existen\
Coinciden los dos · mismo documento y mismo · correo: se une al momento\
Coincide solo una parte · Administración compara · y confirma con un toque\
No aparece todavía · queda en espera y se compara · al llegar un listado nuevo\
Ve su ceremonia, su compra y sus fotos · solo la información de esa persona\
cuando aparece

- **Buscar mi graduación** pide institución, ciudad, grado o programa y documento. Si la institución no está, la escribe; un graduando nunca crea una institución.
- **Siempre recibe la misma respuesta mientras espera:** «Recibimos tus datos. Aquí verás tu graduación cuando esté lista». No se le dice si un documento está en un listado, porque así cualquiera averiguaría datos ajenos.
- **La puerta más corta es la foto lista.** Si el listado trae el correo, el aviso «Tus fotos están listas» invita a crear la cuenta con ese mismo correo, y se une al terminar.
- **Tarjeta de identidad y cédula.** Al cumplir 18 años el número es el mismo y cambia el tipo. Se compara el número; si el tipo no coincide, confirma Administración.
- **La cuenta y el listado guardan distinto el tipo de documento** (`tarjeta_identidad` y `TI`). Hay que traducirlo antes de comparar o nunca coincidirán.

## Pantallas

El menú es Inicio, Mis fotos, Mis paquetes, Mi cuenta y Ayuda. Parte de los componentes de Institución. En celular el menú va abajo, al alcance del pulgar.

### Inicio

Responde una sola pregunta: qué sigue. La tarjeta principal cambia según el momento.

| Momento | Qué ve primero |
| --- | --- |
| Sin unir | «Buscar mi graduación», o en qué va su búsqueda |
| Ceremonia por venir | Fecha, hora, lugar, cuántos días faltan, «Cómo llegar» y «Agregar a mi calendario» |
| Hoy | «Tu ceremonia es hoy», con hora y lugar |
| Ya pasó, sin fotos | «Estamos preparando tus fotos. Te avisamos aquí y a tu correo.» |
| Fotos publicadas | «Tus fotos están listas», con una muestra y el botón «Ver mis fotos» |
| Cambió la fecha, la hora o el lugar | Aviso ámbar con lo de antes y lo de ahora, hasta que toque «Entendido» |
| Cancelada | Aviso rojo. Su compra y su historial siguen visibles y no se cobra el saldo. |

Debajo va lo que sigue con sus paquetes: un pedido sin pagar, un pago en verificación sin pedir que pague otra vez, el dato que falta o el saldo. Si tiene varias ceremonias, primero la próxima y después las anteriores.

### Mis fotos

- Un bloque por compra, con su ceremonia, lo que incluye y su estado: En preparación, Esperando pago o Listas.
- **Esperando pago:** «Tus 10 fotos están listas. Te faltan $80.000 para descargarlas», con «Pagar».
- **Listas:** al tocar una foto se abre grande y se pasa con el dedo. «Guardar en mi celular» baja la original y «Descargar todas» baja un solo archivo, pensado para computador.
- **Fotos físicas:** pide la dirección, y luego muestra «Preparando», «Enviado» con transportadora y guía, y «Entregado».
- «Esta foto no es mía» abre Ayuda con la foto ya elegida.
- Sin paquete de fotos, muestra los que puede comprar. No insinúa que le falta algo.

### Mis paquetes

- **Adquiridos:** un bloque por compra, titulado con el paquete y la fecha, con lo que incluye, total, pagado y saldo. El folio va pequeño, como «Referencia para el banco».
- Abonos con fecha, medio y estado. El saldo solo baja con lo que Finanzas confirma.
- «Pagar» muestra el valor permitido, el QR, la cuenta y la referencia. Después, «Ya pagué» abre el aviso de pago.
- **Ver paquetes** lista los que se venden en el portal, con precio y contenido. El que ya compró dice «Ya lo tienes» y lleva a pagarlo. Un cambio de Administración se ve en máximo 30 segundos y al volver a la pestaña.
- **Mis pagos** reúne los avisados y los confirmados.
- Si el paquete incluye toga o estola, se nombra como parte de la compra. Nunca se dice en qué va su preparación.
- «¿Compraste y no aparece?» abre Ayuda y pide el número del recibo.

### Ayuda

Cuatro motivos: mis datos están mal, un pago no aparece, problema con mis fotos y otra pregunta. Queda con número y estado (Enviada, Respondida, Resuelta) y se responde en la app. El botón de WhatsApp ya está en la pantalla de pago.

### Mi cuenta

Cambia celular, correo y contraseña con códigos, sin escribir la contraseña actual. Si perdió su correo, lo cambia Administración con motivo y registro. Nombre, documento, institución y programa se ven y se corrigen por Ayuda.

### Lo que se agrega en Administración

- **Graduandos por unir.** Cada caso con lo que escribió la persona junto a lo del listado, «Unir» y «No es la misma persona». También «Unir las que coinciden», con la cantidad y confirmación.
- **Fotos:** se elige la ceremonia y la persona para subir, asignar, publicar y retirar. Listas «Falta subir fotos» y «Pagó y no tiene fotos», con días de espera, y «No se pudo avisar».
- **Envíos** de fotos físicas: Preparando, Enviado con transportadora y guía, Entregado con quién recibió, y Devuelto con motivo.
- **Medios de pago:** el QR, la cuenta, el enlace y el WhatsApp que ve el graduando.
- **Pagos avisados:** los avisos y sus comprobantes, solo para mirar.
- **Paquetes:** cuántas fotos digitales y físicas trae cada uno, y si se vende en el portal.
- **Mensajes de graduandos**, con filtro por motivo.

En Finanzas se agrega **Pagos por verificar**.

Uniones, fotos, envíos y mensajes quedan listos para darle permiso a un Colaborador cuando se construya ese rol.

## Fotos

El paquete dice a qué tiene derecho; las fotos son lo que se le entrega. La app guarda las dos cosas por separado y las une por la compra.

|  | Paquete vendido | Fotos del graduando |
| --- | --- | --- |
| Qué es | Lo que compró, con su precio | Los archivos de esa persona en esa ceremonia |
| Quién lo pone | Vendedor o el portal | Administración |
| Qué dice | «10 digitales y 2 impresas» | Las 10 fotos |
| Cuándo cambia | Nunca después de vender | Se pueden agregar o retirar |

Hoy el contenido de un paquete es texto libre, así que la app no sabe si trae fotos. Hay que agregarle dos cantidades, digitales e impresas, y completar una vez los paquetes que ya existen.

**La descarga se abre sola** cuando esa compra queda pagada por completo y confirmada por Finanzas, y no se vuelve a cerrar. Se mira compra por compra: deber un paquete nuevo no bloquea uno ya pagado.

1. **Elegir la ceremonia y la persona.** La lista muestra nombre, documento, paquete y pago, y quién no tiene fotos todavía.
2. **Subir varias a la vez.** Se ve el avance de cada una. Si se cae el internet, se reintenta solo la que faltó.
3. **Asignar una foto a varias personas** cuando salen juntas. Se guarda una sola vez.
4. **Revisar y publicar.** Antes de confirmar muestra las fotos junto al nombre, la ceremonia y el paquete. Avisa si son más o menos de las que compró.
5. **Retirar.** Con motivo y botón rojo. Deja de verse al momento, pero la app no puede borrar lo que la persona ya descargó, y lo dice.

| Regla | Valor |
| --- | --- |
| Tipos | JPG y PNG. Un archivo de otro tipo se rechaza con su nombre y el motivo. |
| Tamaño | Hasta 25 MB por foto |
| Repetidas | La misma foto se guarda una sola vez, aunque sea de varias personas |
| Versiones | Una liviana para ver, una muestra con marca de agua y la original para descargar. Ninguna lleva ubicación ni datos de la cámara. |
| Acceso | Privado. Cada enlace dura cinco minutos y el servidor revisa el permiso cada vez. |
| Sin conexión | No se guardan fotos en el celular por cuenta de la app |

### Dónde se guardan y cuánto cuesta

**Cloudflare R2, como propuso el propietario.** Es un almacén de archivos privado: guarda sin límite de espacio, no cobra las descargas y Railway sigue llevando la web, la API y la base. Las fotos suben del navegador directo a R2, sin pasar por el servidor.

| Opción | Precio por GB al mes | Descargas | Opinión |
| --- | --- | --- | --- |
| Cloudflare R2 | 10 GB gratis, luego [0,0185 USD](https://developers.cloudflare.com/r2/pricing/) | Gratis | Elegida. Deja las fotos fuera del servidor de la app. |
| Railway Buckets | [0,015 USD](https://railway.com/features/storage-buckets) | Gratis | Buena alternativa si se quiere una sola factura |
| Disco de Railway | No calculado | Pasan por el servidor | No sirve: hasta [50 GB iniciales](https://docs.railway.com/volumes/reference) en Pro |

Las dos primeras usan el mismo tipo de conexión, así que cambiar después no obliga a rehacer la app. En local, las fotos van a una carpeta privada del equipo y no hace falta abrir ninguna cuenta para empezar.

Para producción hace falta: la cuenta de Cloudflare a nombre de Master Express, un depósito privado, una clave limitada a ese depósito y una segunda copia de las originales. Una sola copia no basta: hay que cubrir un borrado por error.

Si una ceremonia deja 300 fotos de 8 MB, ocupa 2,4 GB. El tamaño es un supuesto mío; Ernesto debe confirmarlo.

| Ceremonias guardadas | Espacio | Costo al mes en R2 |
| --- | --- | --- |
| 4 | 9,6 GB | Gratis, hasta 10 GB |
| 50 | 120 GB | 2,04 USD |
| 100 | 240 GB | 4,26 USD |

Usa la [tarifa de R2](https://developers.cloudflare.com/r2/pricing/) para cuentas nuevas desde enero de 2027: 0,0185 USD por GB al mes. No incluye las copias livianas, que pesan poco.

El correo sí obliga a decidir. La aplicación ya respeta el límite del plan. El plan gratis de [Resend](https://resend.com/pricing) permite 100 correos al día y una sola ceremonia puede tener más graduandos. Para el lanzamiento hace falta el plan Pro, desde 20 USD al mes y sin límite diario. Mientras tanto, los avisos que no quepan ese día salen al siguiente y el portal los muestra de inmediato.

“Para siempre” también cuesta para siempre: el espacio se acumula cada año. Con estas cifras es poco, pero Ernesto debe saberlo.

### Envío de fotos físicas

La dirección se pide cuando la compra está pagada: departamento, ciudad, dirección, barrio, indicaciones, quién recibe y su celular. Se puede corregir hasta que Administración marque «Enviado». Quien no quiere envío elige «Las recojo». Quién paga el envío, con qué transportadora y dónde se recoge lo define Ernesto.

## Pagos sin integraciones

El graduando paga por fuera y lo reporta en la app. Solo cuenta cuando Finanzas ve el dinero en la cuenta de Master Express.

1. **Elige qué paga:** un saldo o un paquete nuevo. La app muestra cuánto puede pagar y la «Referencia para el banco», como V-000123.
2. **Paga** con el QR o la cuenta de Master Express, desde la app de su banco. En el celular puede guardar el QR como imagen o copiar el número de cuenta, porque no puede escanear su propia pantalla.
3. **Toca «Ya pagué»** y escribe valor, fecha, medio, número del comprobante y quién pagó, y adjunta la foto o el PDF. El archivo es obligatorio, pero no confirma nada.
4. **Queda «En verificación».** El saldo no baja y las fotos no se abren.
5. **Finanzas busca el dinero en el banco** y elige «Sí llegó», «Falta un dato» o «No llegó», con motivo.
6. **Al confirmar** se registra el abono, baja el saldo en todos los roles y, si quedó en cero, se abren las fotos.

### Con qué se cobra

| Medio | Qué cuesta | Cuándo usarlo |
| --- | --- | --- |
| QR del banco de Master Express | En Bancolombia, recibir no tendría comisión en el plan básico, [según una guía independiente](https://digitaltrendy360.com.co/en/qr-bancolombia-para-negocios/). Confirmar con el banco. | El principal. Es una imagen que da el banco. |
| Enlace de Bold | Desde [2,89 % más $900](https://bold.co/pagos-en-linea/link-de-pago), más IVA. En un pago de $100.000 son $3.790 antes de IVA. | Opcional, para quien quiera tarjeta. Se crea en la app de Bold y Administración lo pega. |

El QR del banco puede funcionar por la red Bre-B por dentro. Eso no obliga a integrar nada ni a que la app maneje llaves. El QR fijo [no trae el valor](https://www.tiendana.com/blog/sistemas-pos/como-recibir-pagos-con-bre-b-en-tu-negocio): la persona lo escribe, y por eso la app lo muestra grande y con botón para copiarlo.

### Comprar un paquete desde cero

Nace un **pedido**, no una venta. Guarda el precio cinco días y no suma en Ventas, cartera ni Taller. Con el primer pago confirmado se convierte en venta, marcada «Portal» y sin comisión de vendedor. Si nadie paga, vence solo. Hace falta tener la cuenta unida a una ceremonia.

### Qué puede salir mal con el dinero

| Riesgo | Cómo se evita |
| --- | --- |
| Comprobante falso o editado | Nunca se confirma por la imagen. Finanzas marca «Lo vi en la cuenta» y escribe el valor que llegó. |
| El mismo comprobante dos veces | El número no se repite por medio de pago, tampoco entre personas distintas |
| El vendedor ya había registrado ese pago | Finanzas ve juntos el reporte y los abonos de esa venta |
| Reportes inventados que bloquean la venta | Un reporte no aparta saldo. Hoy un abono sin confirmar sí lo aparta, por eso el reporte se guarda aparte. |
| Paga y no lo reporta | Finanzas lo ve en el banco y lo asigna buscando por folio, nombre o valor |
| Paga otra persona | Se pide el nombre de quien pagó, porque el banco mostrará ese |
| Paga de más o de menos | Se registra lo que llegó. Si no alcanza la mitad, se muestra cuánto falta y ese es el siguiente mínimo. Lo que sobra queda anotado y Ernesto decide si se devuelve. |
| Alguien cambia el QR por el suyo | Solo Administración lo cambia, con su contraseña. Queda el historial y se avisa a los demás administradores. |
| Dos personas confirman a la vez | Vale la primera. La segunda ve que ya está confirmado. |
| Compra dos veces lo mismo | El portal dice «Ya lo tienes». Dos intentos a la vez dejan uno solo. |
| Sube el precio | El pedido respeta su precio hasta vencer. Una venta nunca cambia. |
| Se arrepiente de la compra | La ley da [cinco días hábiles](https://leyes.co/el_estatuto_del_consumidor/47.htm) en ventas a distancia, con excepciones. Un abogado debe decir si aplica a estos paquetes. |

## Relación con los otros roles

El graduando no tiene copia de nada: lee la misma ceremonia, la misma inscripción y la misma venta que usan los demás.

| Rol | Qué le da al graduando | Qué recibe de él | Qué no ve el graduando |
| --- | --- | --- | --- |
| Administración | Une la cuenta, publica fotos, responde | Búsquedas y mensajes | Notas internas y responsables |
| Institución | Nombre, programa y ceremonia | Nada directo | Otros graduandos ni el listado |
| Vendedor | La venta y los abonos que registró | Nada | Quién le vendió, comisiones y notas |
| Finanzas | Confirma los abonos y mueve el saldo | Pagos reportados, para buscarlos en el banco | Caja, cartera y conciliación |
| Taller | Nada | Nada | Todo: ni prendas ni avances |
| Colaborador | Más adelante, fotos, uniones y mensajes si tiene el permiso | Lo mismo que Administración le delegue | Tareas internas |

La institución tampoco ve las fotos, las compras ni si el graduando ya creó su cuenta.

| Dato | Quién lo cambia |
| --- | --- |
| Fecha, hora y lugar | Administración. La institución lo pide. |
| Nombre y documento | Administración, cuando ya hay cuenta |
| Programa o grado | La institución y Administración |
| Correo, celular y contraseña de la cuenta | El graduando. Administración cambia el correo si lo perdió, con motivo. No reemplazan los del listado. |
| Venta y abonos | Vendedor registra y Finanzas confirma |
| Fotos | Administración |

### Correos al graduando

Solo los necesarios: el código y la recuperación, que ya existen, «Tus fotos están listas», cambio de fecha, hora o lugar, cancelación, y pago no encontrado o con un dato pendiente. Los pagos confirmados, la unión de la cuenta y las respuestas de Ayuda se ven en la app, sin correo.

## Casos que hay que prevenir

### Identidad y acceso

| Qué puede pasar | Qué hace la app |
| --- | --- |
| Alguien usa el documento de un compañero | No se une sola, porque el correo no coincide. Administración compara antes de confirmar. |
| Dos cuentas piden al mismo graduando | La primera queda. La segunda pasa a revisión y Administración ve las dos. |
| Dos graduandos se llaman igual | Se distinguen por documento, institución y ceremonia, siempre a la vista |
| Está en el listado sin documento | No se une sola. Administración confirma por nombre, programa y ceremonia. |
| Se unió a la persona equivocada | Se corrige con motivo. El acceso anterior termina en el siguiente toque. |
| Quedó dos veces en el sistema, con tarjeta y con cédula | Administración ve el aviso y une las dos fichas a su cuenta. Es la única excepción a «una cuenta, un graduando». |
| Perdió el correo con el que se registró | Escribe a Master Express. Administración comprueba quién es, retira la cuenta anterior y une la nueva. |
| Un padre separado también quiere entrar | No hay cuentas de familiares. La cuenta es del graduando y el acudiente registrado solo sirve de contacto. |
| La cuenta se suspende | Deja de ver datos y fotos de inmediato, aunque tenga la pantalla abierta |

### Ceremonia y compra

| Qué puede pasar | Qué hace la app |
| --- | --- |
| Lo mueven de ceremonia | Su venta y sus fotos van con él, y ve el cambio |
| Lo quitan de la ceremonia | Con cuenta, venta o fotos no se puede quitar directamente. Con fotos subidas no lo quita nadie: hay que moverlo o quitar antes las fotos. |
| Está en dos ceremonias | Ve las dos, cada una con sus compras y sus fotos |
| Se graduó del colegio y luego de la universidad | Una persona con dos graduaciones. Cada institución ve solo la suya. |
| Cancelan con abonos pagados | Ve la cancelación, su compra intacta y a quién escribir. La app no promete devolución. |
| Un abono sin confirmar | Aparece «Por confirmar» y no baja el saldo |
| La venta quedó a nombre de otra persona | Hoy una venta no se puede anular ni trasladar. Se reporta por Ayuda y queda como pregunta para Ernesto. |
| El paquete no incluye fotos | «Mis fotos» ofrece los paquetes que sí traen. No se pueden publicar fotos sin una compra que las incluya. |

### Fotos

| Qué puede pasar | Qué hace la app |
| --- | --- |
| Publican la foto de otra persona | Se retira al momento, con motivo y registro de quién la abrió |
| Copian el enlace y lo envían | Vence a los cinco minutos |
| Cambian el número en la dirección del navegador | El servidor responde «no existe», igual que con una foto que no está |
| Suben dos veces o dos personas a la vez | Una sola copia y un solo aviso |
| Se corta la subida | Las que entraron quedan. Se reintentan las demás. |
| La foto está dañada o es enorme | Se rechaza esa y siguen las otras |
| Publican y después agregan más | «Tienes 5 fotos nuevas». Un correo al día como máximo. |
| El aviso rebota o no hay correo | Las fotos quedan publicadas y Administración ve «No se pudo avisar» |
| Descarga con poca señal | Se ve la versión liviana. La original se baja solo si la pide. |

### Uso diario

- Tocar dos veces no repite nada, y si se cae la red lo escrito se conserva.
- Una pantalla vacía siempre dice qué falta y quién lo hace.
- Un salón entero registrándose con el mismo wifi cabe: hoy se permiten 120 códigos por conexión cada 15 minutos.
- «Hoy» y «faltan 3 días» se calculan con la hora de Colombia.

### Operación real

| Qué puede pasar | Cómo se evita |
| --- | --- |
| Mezclan las memorias de dos ceremonias y suben fotos cambiadas | Se sube desde una ceremonia ya elegida. Si la fecha de la foto no coincide con la de la ceremonia, avisa. |
| Pierden o borran la memoria antes de subirla | La ceremonia sigue en «Falta subir fotos» y muestra los días que lleva |
| Quien sube las fotos se equivoca de persona entre dos nombres iguales | Documento, programa y paquete siempre junto al nombre, y revisión antes de publicar |
| Alguien pagó y nunca le subieron las fotos | Lista «Pagó y no tiene fotos», por ceremonia y con días de espera |
| El listado llegó con el correo mal escrito | No se une sola. Busca su graduación y Administración corrige el correo. |
| La persona no tiene correo o no maneja celular | El vendedor o Administración la atienden como hoy. La cuenta no es obligatoria para comprar ni para recibir. |
| El colegio reclama por una foto de un menor | Se retira al momento. Queda quién la publicó y cuándo. |
| Nadie revisa los pagos el fin de semana | El reporte dice en cuánto tiempo se revisa. Finanzas ve primero los más antiguos. |
| Todos entran el día que se publican las fotos | Las fotos salen de R2, no del servidor. Los correos salen por turnos y el portal avisa de inmediato. |
| Una foto impresa se devuelve por mala dirección | Estado «Devuelto», se corrige la dirección y se envía otra vez |
| Entregan un paquete físico y digital a medias | Cada parte tiene su propio estado. La compra termina cuando las dos están entregadas. |

## Qué entra en la V1

Entra todo lo descrito. Queda para después: reconocimiento de caras, video, pasarela integrada que confirme sola, elegir fotos para imprimir, código por mensaje al teléfono y ver fotos sin conexión.

### Orden de construcción

1. **Corregir lo que falla** y mostrar hora, lugar y cambios de la ceremonia.
2. **Unir cuentas:** buscar mi graduación y la bandeja de Administración.
3. **Paquetes con cantidad de fotos,** Mis paquetes y Mi cuenta.
4. **Pagos:** medios de pago, reporte, verificación en Finanzas y pedidos del portal.
5. **Fotos y envíos:** subir, publicar, abrir al pagar, descargar, retirar y enviar.
6. **Ayuda y correos.**
7. **Recorrido completo** entre roles, en celular y computador, claro y oscuro, con datos de ejemplo para cada momento.

Es más grande que Institución. Conviene partirlo en dos prompts, del 1 al 4 y del 5 al 7, cada uno con su revisión.

Harán falta migraciones y una dependencia nueva para conectar Laravel con R2 (`league/flysystem-aws-s3-v3`). Las dos se autorizan en el prompt.

### Cuándo está terminado

- [x] Una estudiante del listado crea su cuenta con el mismo correo y ve su ceremonia sin esperar a nadie.
- [x] Otra persona con el documento de ella no ve nada.
- [x] Un comprobante falso o repetido no baja el saldo ni abre las fotos.
- [x] Un cambio de hora aparece en el portal con lo de antes y lo de ahora.
- [ ] El saldo es idéntico en Graduando, Vendedor, Finanzas y Administración.
- [x] Con saldo no se descarga nada, ni con el enlace directo. Al confirmar el último pago, las fotos se abren solas.
- [x] Ninguna respuesta del servidor trae prendas, notas internas, vendedor ni datos de otra persona.
- [ ] Una persona mayor encuentra y guarda una foto en su celular sin ayuda.

## Preguntas para Ernesto

No detienen la construcción. La lista al día, con la 77 y la 78, está en [Preguntas para Ernesto](ME-PREGUNTAS-ERNESTO.md#preguntas-del-rol-graduando).

| Nº | Pregunta | Mientras tanto |
| --- | --- | --- |
| 67 | ¿A qué cuenta y con qué QR se paga? ¿Quiere también un enlace para tarjeta? | Datos de ejemplo que no reciben dinero |
| 68 | ¿Cuántas fotos digitales e impresas trae cada paquete y cuánto pesa cada foto? | Administración escribe las cantidades |
| 69 | ¿Quién revisa que las fotos sean de la persona correcta? | Quien publica, y queda su nombre |
| 70 | ¿Quién autoriza el uso de datos y fotos de un menor? | Su acudiente, al crear la cuenta |
| 71 | ¿Qué se hace con el dinero si se cancela la ceremonia, pagan de más o se arrepienten? | Se muestra la compra y el contacto, sin prometer devolución |
| 72 | ¿Qué número de WhatsApp atiende a los graduandos y en qué horario? | El botón sale cuando Administración guarda el número en Medios de pago |
| 73 | ¿Cómo se corrige una venta hecha a la persona equivocada? | Se reporta y Master Express lo resuelve por fuera |
| 74 | ¿Quién paga el envío, con qué transportadora y cuánto tarda? | Se registra dirección y guía, sin cobrar envío |
| 75 | ¿En cuánto tiempo se revisa un pago y quién lo hace el fin de semana? | «Lo revisamos en un día hábil» |
| 76 | ¿Las ventas del portal le dan comisión a algún vendedor? | No |

La 70 y la 71 debe revisarlas un abogado antes de cargar estudiantes reales.

## Reglas técnicas acordadas

Salen de leer `develop` en `d4ee564`. Si el código dice otra cosa, vale el código y se informa.

### Unión de cuentas

- La unión automática exige correo verificado y el mismo tipo y número de documento, y que haya un solo graduando que coincida. Cuenta y listado guardan el tipo con códigos distintos: se traducen en un solo lugar.
- Se intenta al crear la cuenta, al buscar la graduación, al guardar un listado y al corregir correo o documento.
- Un par que Administración anuló no se une solo otra vez. Administración sí puede volver a unirlo, sin borrar el historial. Hoy lo impiden `VincularGraduando::confirmar` y el índice único `(user_id, graduando_id)`.
- Una unión automática no tiene administrador: se guarda como automática, no se atribuye a una persona. Hoy `decidido_por` es obligatorio.
- Una cuenta tiene un graduando. La excepción es la misma persona repetida, con el mismo número de documento, y solo la une Administración.

### Pagos reportados

- Un reporte no es un abono. Vive en su propia tabla y no cambia abonado, saldo, por verificar ni máximo. En `ComercialController::operar` un abono sin confirmar sí ocupa el máximo.
- Estados: En verificación, Falta un dato, Confirmado, No llegó. Solo se corrige en Falta un dato. No llegó se cierra y se puede reportar otra vez.
- El comprobante no se repite para el mismo medio entre reportes vigentes ni con abonos ya registrados. Espacios, guiones y mayúsculas no lo hacen distinto.
- Finanzas tiene cuatro respuestas: Sí llegó, Ya estaba registrado, Falta un dato y No llegó. «Ya estaba registrado» une el reporte a un abono de esa venta y no crea otro.
- «Sí llegó» crea el abono y lo confirma en una sola transacción. Lo registra la cuenta que reportó y lo confirma Finanzas, así se cumple que sean personas distintas. Se registra el valor visto en el banco, hasta el máximo de la venta. Lo que sobre queda anotado en el reporte como excedente por resolver.
- Un reporte enviado antes de cancelar la ceremonia todavía se puede confirmar, porque el dinero existe. En una cancelada no se ofrece pagar.

### Pedidos del portal

- Un pedido guarda nombre, precio y contenido del paquete durante cinco días y no aparece en ventas, cartera, reportes ni Taller. Con un reporte en verificación no vence.
- El primer pago confirmado lo convierte en venta con el precio guardado, aunque el paquete haya cambiado. La conversión ocurre una sola vez.
- La venta del portal no tiene vendedor. `ventas.vendedor_id` pasa a admitir vacío y se guarda el origen. Toda consulta que une ventas con usuarios debe conservar esa venta y mostrar «Portal», empezando por `ComercialController::incluirAutoria`.

### Archivos

- QR, comprobantes y fotos van a un disco privado elegido por configuración (`ME_ARCHIVOS_DISCO`). En local es una carpeta del equipo; en producción será R2, porque el disco de Railway no es para guardar archivos. Las variables y la regla CORS están en el [README](../../README.md#almacén-de-archivos).
- QR y comprobantes se entregan por una ruta que revisa el permiso cada vez. Las fotos, con un enlace firmado de cinco minutos que el servidor da solo después de revisarlo.
- Las fotos se preparan en la cola `fotos`, con su propio trabajador: una de 25 MB necesita más memoria y tiempo que un correo.
- La limpieza de subidas sin terminar, fotos sin dueño y descargas viejas corre con la agenda de Laravel.
- Volver a cargar los datos de prueba desde cero no borra del disco los archivos de fotos anteriores.
