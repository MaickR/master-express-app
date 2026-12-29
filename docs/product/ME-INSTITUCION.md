# Plan del rol Institución

28 dic 2026 · @Mike · actualizado el 29 dic 2026 con las notas de prueba

La institución pide y prepara sus graduaciones desde la app, y Master Express decide. Todo queda sobre la misma ceremonia que ya usan Administración, Vendedor, Finanzas y Taller.

## Cómo funciona

![Diagram: La institución pide, Master Express decide y la ceremonia es una sola (recorrido de una graduación · 7 pasos)](institucion-recorrido.png)

+ Institución · Master Express
+ 1\. Pide la graduación · fecha, sede, cantidad
+ 2\. Revisa y decide · solo Administración
+ 3\. Ceremonia creada (highlighted) · un registro para todos
+ 4\. Sube el listado · Excel o uno por uno
+ 5\. Confirma el listado · quién, cuándo y cuántos
+ 6\. Opera la ceremonia · Vendedor, Taller, Finanzas
+ 7\. Queda en el historial
+ Cambiar la fecha o cancelar vuelve al paso 1 como solicitud. · La fecha vigente no se mueve hasta que se apruebe.
+ 1\. Pide la graduación → 2. Revisa y decide: envía la solicitud
+ 2\. Revisa y decide → 1. Pide la graduación: pide un dato o explica por qué no
+ 2\. Revisa y decide → 3. Ceremonia creada: aprueba
+ 3\. Ceremonia creada → 4. Sube el listado: avisa y la muestra en el portal
+ 4\. Sube el listado → 5. Confirma el listado
+ 5\. Confirma el listado → 6. Opera la ceremonia: los mismos graduandos, sin copiarlos
+ 6\. Opera la ceremonia → 7. Queda en el historial

Una solicitud no aparta fechas, prendas ni vendedores. Solo al aprobarla nace la ceremonia, y desde ahí cada rol trabaja sobre ese mismo registro.

En la app, **graduación** es el día (fecha, sede y lugar) y **ceremonia** es cada acto de ese día. Una graduación tiene de una a seis ceremonias, como ya funciona hoy en Administración.

| Es del día | Es de cada ceremonia |
| --- | --- |
| Fecha, sede, lugar, persona de contacto y su celular | Hora, cantidad esperada, grados o programas y nombre |
| Servicios, una sola selección | Solo si «Esta ceremonia necesita algo distinto». Si queda igual a lo del día, no se guarda ni se muestra |

Otra fecha u otra sede es otra solicitud. «Pedir otra con estos datos» copia la sede, los servicios y el contacto; nunca la fecha.

## Quién crea la institución y la graduación

Hay dos puertas y las dos terminan en el mismo registro: la institución la pide desde su portal, o Administración la crea directamente.

| Situación | Qué hace Administración | Qué hace la institución |
| --- | --- | --- |
| Ernesto cierra el trato en persona | Crea la institución con nombre, tipo, NIT, sede, ciudad y contacto. Luego crea la graduación, que nace aprobada. | Nada todavía. Aparece como «Sin cuenta». |
| Después quiere entrar a la app | Toca «Invitar» y escribe el correo del representante. | Abre el enlace, revisa los datos ya llenos y crea su contraseña. Es el pre-registro. |
| Se registra sola, sin invitación | Ve «Ya existe con este NIT», compara lo escrito con lo guardado y la une. | Llena el formulario normal. Al aprobarla encuentra su graduación ya creada. |
| Pide la graduación desde el portal | Aprueba, pide un dato o no aprueba. | Sigue la respuesta en Solicitudes. |

- **No empieza de cero.** La cuenta se une a la institución que ya existe, con sus sedes, graduaciones y listados.
- **Nadie ve datos por escribir un NIT.** Antes de la aprobación, quien se registra solo lee «Solicitud recibida». No se le dice que la institución ya existe.
- **Si los datos no coinciden, no se reemplazan.** Administración ve lo guardado junto a lo recibido y elige cuál queda, campo por campo.
- **Si Ernesto no tiene el NIT,** la crea sin él, con la marca «Falta el NIT». La app avisa si ya hay un nombre parecido.
- **Siempre se sabe el origen.** Cada graduación dice si la pidió la institución o la creó Master Express, quién lo hizo y cuándo.

### El NIT

Se escribe con o sin puntos, guion o dígito final, y siempre se guarda igual: el número solo. El dígito de verificación lo calcula la app, y se muestra como `900.123.456-8`. Si alguien escribe un dígito que no corresponde, se le avisa antes de enviar.

### El código de verificación

El código es el mismo en local y en producción. Lo que cambia es a dónde llega.

| Dónde | Hoy | Cómo queda |
| --- | --- | --- |
| En el equipo de Mike | `npm run dev:local` no abre un buzón ni el proceso que envía los correos, así que el código no llega | El mismo comando abre las dos cosas y muestra la dirección del buzón de prueba |
| En producción | Solo admite Resend por el puerto 465, que algunos servidores bloquean | Resend por su conexión web, con dominio verificado y el proceso de envío siempre encendido |
| Si el correo falla | Dice que no está disponible | Dice qué pasó, guarda lo escrito y deja reintentar. Administración ve el fallo. |

Con el buzón de prueba y el proceso de envío encendidos, el registro completo funcionó: llegaron los cuatro códigos y el enlace de activación. El correo real no se probó.

## Lo que ya existe y lo que falla hoy

Revisado leyendo el código de `feat/inventario-base` en `7cab52d`. El 28 de diciembre se probó en la app, en 5e9a424 y con datos ficticios. Ya funciona el registro con código al correo, la aprobación o el rechazo con motivo, la activación por enlace y un portal que solo consulta. La institución no puede pedir, subir ni confirmar nada.

Estos fallos se corrigen antes de construir pantallas nuevas:

| Qué pasa hoy | Por qué importa | Cómo queda |
| --- | --- | --- |
| El servidor le manda a la institución el responsable y las observaciones de cada ceremonia. La pantalla no los muestra, pero viajan. | Son notas internas de Master Express. | No se envían. Lo que la institución deba saber va en la solicitud o en un mensaje para ella. |
| La institución ve documento, correo y teléfono de cada graduando de su ceremonia. | Puede haber menores y datos que ella no entregó. | Documento con solo los últimos cuatro números. Correo y teléfono no se muestran. |
| Con el NIT ya registrado, la solicitud no se puede aprobar. | Un segundo representante no tiene cómo entrar. | Se aprueba como representante de la institución que ya existe. |
| El mismo NIT con guion y sin guion cuenta como dos distintos. | El mismo colegio puede quedar repetido. | Se guarda el número limpio y se comprueba el dígito de verificación. |
| Una sede solo nace al aprobar el registro, y cada representante ve una sola. | Una universidad con dos sedes no se puede manejar. | Se agregan sedes, y el representante ve una o todas. |
| Una institución solo existe si alguien se registra con su correo. | Ernesto no puede programar un colegio que nunca entró a la app. | Administración también puede crearla. El representante se une después. |
| No hay forma de quitarle el acceso a un representante. | Si la secretaria se va del colegio, sigue entrando. | Administración suspende, cambia o reactiva el acceso, y aplica de inmediato. |

### Otros errores encontrados al usar la app

| Tipo | Qué pasa | Cómo queda |
| --- | --- | --- |
| Funcional | Registré el mismo colegio con `900123456-7`, `9001234567` y `900123456`. Se aprobaron los tres y quedó tres veces. | Un solo registro por NIT |
| Funcional | El NIT con puntos no se puede escribir ni pegar. El ejemplo del formulario, `900123456-7`, tiene mal el último dígito. | Acepta cualquier forma. El ejemplo correcto es `900.123.456-8`. |
| Funcional | Se puede crear dos veces la misma graduación: mismo colegio, día y lugar. | Pregunta «Ya hay una ese día. ¿Es otra?» |
| Funcional | El mismo número entra como tarjeta de identidad y como cédula, y quedan dos personas. Le pasará a todo el que cumpla 18 años. | Avisa que el número ya existe y Administración decide si es la misma persona |
| Funcional | Una persona puede quedar en dos ceremonias del mismo día sin ningún aviso. | Pide confirmar |
| Operativo | Se permiten 15 códigos cada 15 minutos por conexión. Un salón entero con el mismo wifi se bloquea. | El límite estricto queda por correo; el de la conexión sube |
| Operativo | Después de enviar el registro no hay dónde ver cómo va. | El correo trae un enlace para consultar el estado |
| Operativo | El graduando sin unir solo lee que debe esperar, sin decir de qué institución viene. | Un formulario corto, «Buscar mi graduación» |
| Visual | En el teléfono hay seis filtros antes del primer graduando, aunque exista una sola institución y sede. | Buscador y un botón «Filtros»; los de una sola opción no salen |
| Visual | Inicio dice «Instituciones autorizadas» y «Sin vínculo». Son palabras del sistema. | El nombre del colegio y «Sin cuenta todavía» |
| Visual | La bienvenida tiene una sola línea, «Tu portal institucional», que no explica nada. | Tres pasos: pide, sube el listado, confirma |

## Pantallas

Son cinco en el menú, no las ocho de las notas, para que una secretaria encuentre todo sin aprender el sistema. Todas siguen lo acordado en Taller: botones completos en teléfono, tarjeta activa resaltada, iconos en pestañas, indicaciones en los campos, claro y oscuro.

### 1. Inicio

Responde qué viene y qué falta.

- **Próxima graduación.** Fecha, días que faltan, sede, lugar, horas y cuántos graduandos hay de los esperados. Botón «Ver graduación».
- **Cuatro cifras que se tocan.** Próximas ceremonias, graduandos inscritos, solicitudes en revisión y cosas por atender. Cada una abre su listado ya filtrado y se actualiza sola.
- **Por atender.** Cada fila dice qué falta y lleva al lugar exacto: subir el listado, confirmar el listado, completar documentos o responder a Master Express.
- **Botón principal.** «Pedir una graduación».
- **Primera vez.** La bienvenida explica el rol. Si no hay nada programado, la pantalla guía a hacer la primera solicitud.

### 2. Graduaciones

Lista de próximas, realizadas y canceladas, con búsqueda y filtros por sede y año. Las solicitudes que aún no se aprueban salen aparte, con «Esperando respuesta de Master Express», para que nadie crea que ya tiene fecha.

Al abrir una hay tres pestañas:

| Pestaña | Qué muestra | Qué se puede hacer |
| --- | --- | --- |
| Información | Fecha, sede, lugar y cada ceremonia con su hora, programas o grados y cantidad | Pedir un cambio, pedir cancelación |
| Graduandos | Inscritos por ceremonia y estado del listado | Agregar uno, subir Excel, corregir, mover de ceremonia, quitar, confirmar, descargar |
| Movimientos | Solicitudes, respuestas y cambios, con persona y fecha | Consultar |

### Formulario: Pedir una graduación

Se abre desde Inicio o Graduaciones y tiene cuatro pasos. No se avanza sin completar el anterior, y se puede guardar como borrador.

1. **Cuándo y dónde.** Sede, fecha en calendario sin días pasados y lugar si ya lo saben. Una sola fecha.
2. **Ceremonias.** Cuántas son, de una a seis. Por cada una: nombre, hora si la saben, cantidad esperada y programas o grados.
3. **Qué necesitan.** Fotografía, togas, birretes, estolas u otro, para todo el día. Una ceremonia puede pedir algo distinto. También la persona de contacto y su celular. Al aprobar, los servicios quedan en la graduación.
4. **Revisar y enviar.** Cuatro bloques: cuándo y dónde, cada ceremonia, servicios y contacto, cada uno con «Corregir». Avisa que enviar no reserva la fecha. Al enviar dice la fecha, el número de la solicitud y dónde llega la respuesta.

### 3. Graduandos

Todos los graduandos de sus ceremonias, buscables por nombre y filtrables por ceremonia, programa y pendiente. En un colegio la columna se llama Grado o grupo; en una universidad, Programa. No aparecen ventas, saldos ni prendas. «Subir el listado» y «Agregar graduando» están aquí y en la pestaña de cada graduación. Sin una graduación aprobada, la pantalla explica por qué no salen.

### 4. Solicitudes

Todo lo que la institución pidió y lo que respondió Master Express, con número, estado y fecha. Tiene tres pestañas: En revisión, Te toca responder y Resueltas. Desde el detalle se responde, se retira la solicitud o se abre WhatsApp con el número de la solicitud ya escrito.

### 5. Mi institución

Datos de la entidad, representantes y una tarjeta por sede con sus próximas graduaciones, graduandos y encargado. El Principal agrega y renombra sedes; Administración, igual desde Instituciones. Una institución sin sede queda con «Principal». El nombre y el NIT solo se cambian con una solicitud. La cuenta personal, la contraseña y el tema siguen en el menú de perfil, igual que en los demás roles.

### Lo que se agrega en Administración

- **Solicitudes de graduación.** Bandeja nueva con lo pedido, lo que ya hay programado ese día y tres botones: Aprobar, Pedir un dato y No aprobar. Aprobar abre el formulario de evento ya lleno, para ajustarlo antes de confirmar.
- **Cambios.** Muestra cómo está hoy y cómo quedaría. También cuántos inscritos y ventas hay, y si Taller ya empezó.
- **Instituciones.** Crear una institución, agregar y renombrar sedes y manejar el acceso de los representantes.

## Funciones internas

### Solicitudes

Una sola mecánica sirve para pedir una graduación, cambiar fecha, hora, lugar o cantidad, cancelar, corregir datos de la institución, mover o quitar a un graduando comprometido y hacer una consulta.

| Estado | Qué significa | Quién sigue |
| --- | --- | --- |
| Borrador | Guardada sin enviar | Institución |
| En revisión | Master Express la recibió | Master Express |
| Falta un dato | Master Express preguntó algo | Institución |
| Aprobada | Se aplicó el cambio o se creó la graduación | Nadie |
| No aprobada | Tiene el motivo escrito | Nadie |
| Retirada | La institución la canceló antes de la decisión | Nadie |

- Tocar Enviar dos veces, o perder internet en ese momento, deja una sola solicitud.
- Solo cabe un cambio en revisión por graduación, para que no se contradigan.
- Si Administración cambió la graduación mientras tanto, la aprobación se detiene y muestra lo nuevo.
- La decisión queda en el portal aunque el correo falle.

### Listado en Excel

1. **Elegir la ceremonia y bajar la plantilla.** Trae Nombres, Apellidos, Tipo de documento, Número, Programa o Grado, Correo y Celular. Los dos últimos son opcionales. El botón **?** muestra un ejemplo.
2. **Subir el archivo.** Se acepta Excel o CSV con otros nombres de columnas, colores o títulos arriba. No se ejecutan fórmulas ni macros.
3. **Emparejar las columnas.** La app lo hace sola y solo pregunta por las que no reconoce.
4. **Unir programas repetidos.** «Ing. Sistemas» e «INGENIERÍA DE SISTEMAS» se muestran juntos para dejar un solo nombre.
5. **Revisar fila por fila.** Cada una queda como Lista, Con error, Ya está inscrita o Necesita revisión. Los errores se corrigen ahí mismo. Se puede quitar una fila o «Quitar todas las repetidas».
6. **Guardar las listas.** Entran todas juntas o ninguna. Al final se descarga el resumen.

Reglas del listado:

- **Subir otro archivo nunca borra a nadie.** Solo agrega o propone correcciones.
- **La persona se reconoce por su documento, no por el nombre.** Si el documento ya existe con otro nombre, la fila pasa a Master Express. La institución solo ve «Necesita revisión», sin datos ajenos.
- **Sin documento también entra**, marcada como «Falta el documento». Si hay dos nombres iguales en la ceremonia, la app pregunta antes.
- **Tipos de documento.** Hoy solo se aceptan cédula y tarjeta de identidad. Se suman cédula de extranjería, pasaporte y PPT para no dejar por fuera a extranjeros.
- **Quitar a alguien** solo se puede si no tiene venta, prenda ni cuenta unida. Si la tiene, se convierte en solicitud.
- **Mover de ceremonia** sigue la misma regla. La inscripción es la misma, así que su venta, sus prendas y su cuenta van con ella.
- **Quien ya está en otra ceremonia** de la misma institución que no ha pasado se avisa al subir o agregar, con «Mover a esta» o «Va en las dos». Si son varias, «Mover todas aquí» y «Todas van en las dos» deciden por todas, después de confirmar la cantidad. Quedan fuera, con su cantidad y el motivo, las que tienen venta, prendas o cuenta, las que solo coinciden en el nombre y las que están en varias ceremonias o en otra sede. Nada cambia hasta guardar. De otra institución no se dice nada.

### Confirmar el listado

Cuando está completo, el representante toca «Confirmar listado» y queda escrito quién, cuándo y cuántos. Si después cambia algo, la app dice «Cambió después de confirmar» y pide confirmarlo otra vez. Vender y preparar no se bloquean mientras tanto.

### Representantes y suplantación

|  | Principal | Apoyo |
| --- | --- | --- |
| Qué ve | Toda la institución | Las sedes que le asignen |
| Listados | Sí | Sí |
| Pedir graduaciones y cambios | Sí | Sí |
| Pedir cancelación | Sí | No |
| Agregar y renombrar sedes, y proponer representantes | Sí | No |

- Una sola persona puede manejar todo: por defecto, el primero que se aprueba es Principal.
- Nadie entra solo por saber el NIT. Quien pida representar una institución que ya existe queda pendiente, y el Principal actual recibe un aviso.
- Antes de aprobar, Administración escribe cómo comprobó a la persona. Por ejemplo: «llamé al teléfono publicado por el colegio». No sirve el teléfono que vino en la solicitud.
- El registro pide además cargo y ciudad, que hoy no existen.

### Avisos

Las novedades salen en «Por atender» y en Solicitudes. Estos son los únicos correos:

| Quién | Cuándo |
| --- | --- |
| Master Express | Registro de una institución, graduación nueva, cambio de fecha y cancelación. A la dirección de `ME_CORREO_AVISOS_ADMIN`. |
| Institución | Invitación o activación, solicitud recibida, aprobada, no aprobada con motivo y «falta un dato» |
| Representante principal y encargado de la sede | Administración cambió la fecha, la hora o el lugar, o canceló, sin una solicitud. Un correo a cada uno con lo de antes y lo de ahora. Otros cambios no avisan, y al aprobar una solicitud solo sale la respuesta |
| Graduando | Su código y la recuperación de la contraseña |

Los listados, los borradores y las consultas no envían correo; tampoco pedir que se mueva o se quite a un graduando. Se responden en el portal. Una campana común para todos los roles conviene hacerla en la revisión final, no solo aquí.

## Relación con los otros roles

No se copia información entre roles: todos leen la misma ceremonia y el mismo graduando inscrito.

| Rol | Qué recibe de la institución | Qué le devuelve | Qué no ve la institución |
| --- | --- | --- | --- |
| Administración | Solicitudes, listados y representantes por aprobar | Decisión, motivo y programación | Notas internas |
| Vendedor | Graduandos inscritos. Si está autorizado para la ceremonia, los ve sin que nadie se los asigne. | Los que inscribe el día de la ceremonia aparecen como «Agregado por Master Express» | Vendedor, ventas y saldos |
| Taller | Fecha, inscritos y cantidad esperada. Ya avisa cuando alguno cambia. | Nada | Prendas y avances, por decisión de Mike |
| Finanzas | Nada directo: solo nombres de institución y ceremonia para filtrar | Nada | Pagos y cartera |
| Graduando | Su nombre, programa y ceremonia ya cargados, listos para que Administración una la cuenta | Nada automático. Si ve un dato mal, avisa a Master Express. | La cuenta personal del estudiante |
| Colaborador | Hoy solo ve a quienes él registró. Si debe atender estos listados se decide en su plan. | Nada por ahora | Tareas internas |

**El caso del estudiante y su universidad.** La universidad sube a María con su cédula y su programa. María crea su cuenta y Administración la une con ese registro. Las dos ven la misma fecha, lugar y programa. Si cambia la fecha, cambia para las dos, para el vendedor y para Taller.

**No se cuenta doble.** Si se esperan 100 graduandos y luego se inscriben esos mismos 100, el sistema muestra «100 de 100». Lo esperado nunca se suma a lo inscrito, y Taller sigue confirmando a mano cuántas prendas prepara.

### Quién manda sobre cada dato

Cada dato tiene un solo dueño. Los demás lo leen o piden cambiarlo, y así nadie pisa a nadie.

| Dato | Lo cambia | Los demás |
| --- | --- | --- |
| Nombre y NIT de la institución | Administración | La institución pide el cambio |
| Fecha, lugar y ceremonias | Administración | La institución pide el cambio; los otros roles lo ven al momento |
| Quién está inscrito y en qué programa | La institución y Administración | Vendedor agrega el día de la ceremonia, según su permiso |
| Nombre y documento de la persona | Administración, si la persona tiene cuenta o está en otra institución. Si no, la institución que la subió. | Piden la corrección |
| Correo y teléfono de la cuenta | El graduando | La institución no los ve |
| Ventas y pagos | Vendedor y Finanzas | La institución no los ve |
| Prendas | Taller | La institución y el graduando no las ven |

### Colegio y universidad

Es el mismo rol y las mismas pantallas. Cambian las palabras y algunas reglas.

|  | Colegio | Universidad |
| --- | --- | --- |
| Agrupa por | Grado y grupo, como 11 A | Programa, como Enfermería |
| Documento sugerido | Tarjeta de identidad | Cédula |
| Menores de edad | Casi todos. Pide declarar la autorización al subir el listado. | Pocos. La misma declaración aplica si los hay. |
| Lo normal | Una o dos ceremonias al año, una sede | Varias al año, varias sedes y programas |
| Representantes | Suele bastar uno | Principal y Apoyo por sede |

### El graduando que busca su institución

En «Buscar mi graduación» escribe la institución, la ciudad, su grado o programa y su documento. Un graduando nunca crea una institución.

| La institución | Qué ve el graduando | Qué ve Administración |
| --- | --- | --- |
| Tiene cuenta y ya subió el listado | «Estamos revisando tus datos» | La coincidencia por documento, lista para unir con un toque |
| Existe, pero sin cuenta o sin listado | «Recibimos tus datos. Te avisamos cuando tu graduación esté lista.» | La solicitud en espera. Al llegar el listado, propone la unión. |
| No existe | El mismo mensaje | «3 graduandos preguntan por este colegio», para que Ernesto lo contacte |

La app nunca le dice al graduando si un documento está en un listado, porque así cualquiera podría averiguar datos de otro.

## Conflictos que hay que prevenir

| Qué puede pasar | Cómo se previene |
| --- | --- |
| Una institución intenta ver datos de otra | El servidor revisa institución y sede en cada consulta y descarga, no solo en la pantalla. Se prueba con dos colegios que comparten un estudiante. |
| Dos colegios se llaman igual | Se distinguen por NIT y ciudad, siempre visibles al elegir |
| Una comunidad tiene varios colegios con el mismo NIT | Cada colegio es una sede. Falta que Ernesto lo confirme (pregunta 64). |
| Una persona se graduó del colegio y años después de la universidad | Es una sola persona con dos inscripciones. Cada institución ve solo la suya. |
| La institución sube a alguien que ya existe con otro nombre | No se cambia nada. La fila queda «Necesita revisión». |
| Ernesto crea la graduación y el colegio pide la misma | Al revisar, Administración ve la que ya existe ese día y une la solicitud a ella |
| Dos personas editan a la vez | Gana la primera. La segunda ve lo nuevo antes de guardar. |
| Cambia la fecha y ya hay ventas o prendas | Administración ve cuántas hay antes de aprobar. Vendedor, Taller y Graduando reciben la fecha nueva. |
| El representante deja el colegio | Se suspende su acceso; la institución y su historial quedan |
| Alguien se hace pasar por el colegio | Administración comprueba por un teléfono público y escribe cómo lo hizo |
| Se corta internet al enviar | Lo escrito se conserva y reintentar no lo duplica |
| La persona tiene poca práctica | Una acción principal por pantalla, palabras comunes, una indicación en cada campo y la siguiente tarea siempre en Inicio |

## Qué entra en la V1

Entra todo lo descrito arriba. Esto queda fuera de la V1, aunque está en las notas. Mike confirmó el 28 de diciembre dejar precios y documentos para después.

| Queda para después | Motivo |
| --- | --- |
| Propuestas con precio y aceptación | No se sabe si las instituciones le pagan a Master Express. Construirlo ahora sería inventar la regla. |
| Documentos y contratos | Falta elegir dónde se guardan los archivos y quién puede abrirlos. Mientras tanto se envían por correo o WhatsApp. |
| Avance de prendas y recibir entregas | Mike decidió el 27 de diciembre que la institución no ve prendas. |
| Permisos distintos por cada ceremonia | Con Principal y Apoyo por sede alcanza para empezar. |
| Uso sin conexión | No conviene dejar listados de estudiantes guardados en el equipo. Sin internet, la app lo dice y no envía nada. |

## Preguntas para Ernesto

Ninguna frena la construcción. Mientras responde se usa la regla provisional. La lista del proyecto va en la 53, así que estas van de la 54 a la 66.

| Nº | Pregunta | Mientras tanto |
| --- | --- | --- |
| 54 | ¿Quién puede representar a un colegio o universidad y cómo lo comprueba usted? | Administración aprueba y escribe cómo lo comprobó. |
| 55 | ¿Las instituciones le pagan algo directamente a Master Express, o solo pagan las familias? | La institución no ve precios ni pagos. |
| 56 | ¿Con cuántos días de anticipación se puede pedir una graduación? | Cualquier fecha desde hoy. Administración decide. |
| 57 | ¿Hasta cuándo puede la institución cambiar la fecha o el listado? | La fecha, siempre con aprobación. El listado, hasta el día de la ceremonia. |
| 58 | ¿Qué pasa si se cancela cuando ya hay ventas o prendas preparadas? | Se pide como solicitud y Administración ve lo que ya está en marcha antes de decidir. |
| 59 | ¿Quién confirma el listado final y qué datos exige: documento, correo, celular? | Confirma el representante. Obligatorios: nombre y programa o grado. El documento se pide, pero no bloquea. |
| 60 | ¿Se le puede vender a un graduando del listado que no tiene documento? | Sí, porque la institución responde por él. Hoy, si lo agrega un vendedor sin documento, no se puede. |
| 61 | ¿Qué servicios pide normalmente una institución? | Fotografía, togas, birretes, estolas y otro. |
| 62 | ¿Qué número de WhatsApp atiende a las instituciones y en qué horario? | El botón no aparece hasta tener el número. |
| 63 | ¿Quién consigue la autorización para usar datos de estudiantes menores? | La institución declara que la tiene al subir el listado, y queda registrado quién y cuándo. |
| 64 | ¿Hay colegios distintos que usan el mismo NIT, por ejemplo de una misma comunidad? | Se registra una institución y cada colegio como sede. |
| 65 | ¿Qué correo recibe los avisos de Master Express en producción? | El que se escriba en `ME_CORREO_AVISOS_ADMIN`. Sin él no sale ningún aviso y todo sigue en Administración. |
| 66 | Si mueven a un graduando que ya compró, ¿lo sigue atendiendo el mismo vendedor? | La venta va con la persona. Administración revisa en Asignaciones quién atiende la ceremonia nueva. |

La 63 debe revisarla un abogado antes de cargar estudiantes reales. La [Ley 1581 de 2012](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981), artículo 7, restringe de forma especial el uso de datos de menores.

## Orden de construcción

Institución va primero, luego Graduando y luego Colaborador. El listado de la institución crea los registros a los que después se unen las cuentas de los graduandos.

1. **Base segura.** Los errores encontrados, el NIT, el código en local y producción, y crear o invitar una institución.
2. **Solicitudes.** Pedir, decidir y crear la graduación, con la bandeja de Administración.
3. **Portal.** Inicio, Graduaciones, Solicitudes y Mi institución.
4. **Listados.** Agregar, subir Excel, confirmar y quitar.
5. **Revisión completa.** Recorrido entre roles en computador y teléfono, claro y oscuro.

### Cuándo está terminado

- [x] Un colegio nuevo se registra, se aprueba, pide su graduación y la ve programada.
- [x] Administración crea un colegio y su graduación; después el colegio se registra con el mismo NIT y encuentra todo, sin repetirse.
- [x] Una segunda persona del mismo colegio entra sin crear otra institución.
- [x] Con dos sedes, el Apoyo de una no ve la otra ni cambiando la dirección en el navegador.
- [x] Un Excel desordenado de 120 estudiantes, con tildes, Ñ, repetidos y errores, entra bien y explica cada fila rechazada.
- [x] Subir el mismo archivo dos veces no duplica a nadie.
- [x] Un cambio de fecha aprobado se ve igual en Institución, Graduando, Vendedor, Taller y Administración.
- [x] Al suspender a un representante, su siguiente clic ya no abre datos.
- [x] Ninguna respuesta del servidor a la institución trae notas internas, ventas, pagos ni prendas.

### Notas técnicas para el prompt

**Base44.** La carpeta `base44/` se conserva hasta el final como referencia de la versión 0.1 de Ernesto. De ahí sale la idea que se mantiene: institución, fecha, lugar y número de ceremonias en un solo formulario corto. Allá la institución era un texto dentro de cada evento, y por eso se repetía.

- **Reutilizar.** `ProgramarEvento` y `ModificarEvento` al aprobar, para no crear otra forma de programar. También `PanelOperativo`, `Metrica`, `TablaAdaptable`, `CampoFecha` y `Tabs`.
- **Base de datos.** Hacen falta migraciones: solicitudes y mensajes, confirmaciones de listado, alcance y estado del vínculo, cargo y ciudad, y NIT normalizado. Hoy `vinculos_institucionales` exige una solicitud única y admite un solo vínculo por persona e institución. Revisar NIT repetidos antes de migrar.
- **Excel.** El proyecto usa `xlsx` 0.18.5 solo en pruebas desde la limpieza. Las versiones anteriores a 0.20.2 tienen [una falla de seguridad al leer archivos](https://advisories.gitlab.com/npm/xlsx/CVE-2024-22363/). La corrección no está en npm. No sirve para leer archivos de terceros: hay que elegir otro lector, con tope de tamaño y filas. Laravel valida todo de nuevo.
- **NIT.** El dígito de verificación [no hace parte del número](https://siemprealdia.co/colombia/impuestos/digito-de-verificacion-del-nit/) y se calcula. La unicidad va sobre el número solo.
- **Permisos.** El alcance por sede se resuelve en Laravel para eventos, graduandos, conteos y descargas. Hoy `CeremoniaResource` agrega responsable y observaciones a cualquier consulta que traiga ceremonias.
