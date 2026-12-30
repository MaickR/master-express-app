# Alcance de producto V1

## Decisiones aprobadas

MasterExpress Control se orienta a la operación de ceremonias de grado. El catálogo de V1 incluye exactamente estos siete roles:

- Administrador
- Colaborador
- Vendedor
- Finanzas
- Taller (código interno `inventario`)
- Graduando
- Institución

V1 se entrega sin autenticación multifactor (MFA). La matriz de permisos de estos roles queda por validar con Ernesto.

## Funcionalidad base de V1

- Gestionar ceremonias y eventos.
- Registrar graduandos y consultar la información de su operación.
- Gestionar ventas, gastos, resúmenes financieros y reportes básicos.
- Incluir Producción transversal como prioridad P0 de Taller, junto con la preparación por ceremonia y el control físico de Inventario. El alcance operativo y cada facultad se desarrollan según el [plan ME-TAL-F0A](ME-INVENTARIO.md) y las decisiones que correspondan.
- Dar a Institución su portal: pedir y seguir graduaciones, preparar y confirmar el listado, y administrar sedes y representantes. Reglas y pantallas en [ME-INSTITUCION](ME-INSTITUCION.md).

El alcance describe el producto. La [línea base técnica](../engineering/BASELINE.md) identifica las capacidades observadas en el código y las verificaciones pendientes.

## Portal del graduando

Se entrega en dos partes, según [ME-GRADUANDO](ME-GRADUANDO.md):

- Primera, construida y pendiente de aceptación: registro con autorización, unión de cuentas, «Buscar mi graduación», Inicio, Mis paquetes, Mi cuenta, paquetes del portal, medios de pago y verificación de pagos.
- Segunda, construida y pendiente de aceptación: Mis fotos, envíos, Ayuda y los correos de fotos y de cambios de la ceremonia.

## Reglas globales de diseño

- Aplicar mínimo privilegio y proteger el acceso a los registros y datos personales.
- Mantener consistencia entre registros operativos, datos financieros y reportes.
- Mantener trazabilidad de cambios sensibles y validar con el responsable qué eventos deben quedar registrados.
- Usar español de Colombia para los textos del producto y los términos del dominio.

## Fases posteriores

- Fotografía avanzada y reconocimiento facial.
- Evolución a SaaS.
- Para Institución: propuestas con precio, documentos y contratos, avance de prendas, permisos por ceremonia y uso sin conexión ([motivos](ME-INSTITUCION.md#qué-entra-en-la-v1)).
- Para Graduando: reconocimiento de caras, video, pasarela que confirme sola, elegir fotos para imprimir, código por mensaje al teléfono y fotos sin conexión.

## Decisiones provisionales para validar con Ernesto

Las agrupaciones de funcionalidad sirven para conversar sobre V1. No asignan permisos ni cierran estas decisiones:

- Matriz de permisos por rol, alcance de los registros visibles y acciones que requieren aprobación.
- Alta de usuarios, registro de graduandos, recuperación de acceso y participación de las instituciones.
- Estados y transiciones de ceremonias, ventas y pagos, manejo de excepciones y responsables de cada paso.
- Cálculo y redondeo de importes, ajustes y conciliación, junto con el detalle de los reportes y sus responsables.
- Flujo de inventario, movimientos, asignaciones y relación con la operación de las ceremonias.
- Eventos de auditoría, acceso a reportes y exportaciones, y conservación de datos.
