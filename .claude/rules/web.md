---
paths:
  - "apps/web/**"
---

# Reglas de la web

Cómo se ve: [DESIGN](../../docs/engineering/DESIGN.md). Reglas comunes a todas las zonas: [STANDARDS](../../docs/engineering/STANDARDS.md).

## Código

- **ME-REG-REUSE-01.** Busque primero en `src/shared/components`, `src/shared/ui`, `src/shared/hooks` y `src/shared/utils`. Un componente nuevo exige que ninguno cubra el caso. La sesión y las llamadas a Laravel pasan por `features/acceso/cliente-sesion.ts`.
- Código nuevo en TypeScript estricto cuando el archivo lo permita. Justifique cada `any`. No migre JSX a TSX sin autorización.
- Valide con Zod lo que llega de Laravel. Derive valores en lugar de duplicar estado.
- Escriba completas las clases de Tailwind. Las que se arman al ejecutar no llegan al CSS de producción.
- **Reglas visibles de todos los roles** ([ME-REG-DESIGN-03 a 14](../../docs/engineering/DESIGN.md#reglas-visibles-de-todos-los-roles)). La ayuda dentro de un campo es una indicación («Escribe los nombres»), nunca un valor de ejemplo; lo que quita o no aprueba se confirma en rojo con `peligro`; `CampoFecha` y `CampoHora` en lugar de `type="date"` y `type="time"`; toda fecha a la vista como «31 de diciembre de 2026»; avisos con `avisar`, que exige qué pasó y qué sigue; celular de 10 dígitos con `CampoCelular`; cantidades con `CampoCantidad`; botones de una decisión dentro de `.acciones`. Prueba: `tests/reglas-visibles.mjs`.
- Pesos con `CampoImporte` y `formatoCOP`; fechas con `CampoFecha` y `fechaColombiana` (`America/Bogota` para instantes; el día no cambia en fechas civiles). Conserve los ceros iniciales de documentos, teléfonos y recibos.
- Una acción que sustituye a otra usa su propio elemento (`key`). Reutilizar el nodo puede convertir un clic en un envío.

## Consultas y escrituras

- Los filtros se aplican solos (`useFiltrosAutomaticos`, 300 ms en texto), vuelven a la página 1, cancelan la consulta anterior y ofrecen «Limpiar filtros». No se consulta un rango inválido. Filtro, límite y orden los resuelve el servidor.
- **ME-REG-AUTOUPDATE-01.** Una vista visible se revalida tras guardar, al recuperar foco o red y en su intervalo. No muestre «Actualizar» si la consulta está vigente; el reintento es para el fallo. No llame tiempo real a una consulta periódica.
- TanStack Query pausa sin red. Una escritura que no admite cola usa `networkMode: 'always'` y comprueba la conexión antes de guardar la intención.
- Guarde la intención y su `operation_id` antes de enviar. Con resultado incierto, repita la misma solicitud o consulte su estado; nunca cree otra. Un valor inválido detiene todo el envío: no lo omita. «Ocupado» se marca solo con una solicitud en curso.
- **ME-REG-BANDEJA-01.** Que un registro salga de una bandeja no prueba su resultado. Sin respuesta autorizada, diga que está por comprobar. Una intención enviada no vuelve a ser editable hasta conocer su resultado.
- Un 401, 403, 404 o 419 retira los datos que quedaban en pantalla. Un fallo de red puede dejarlos, marcados como desactualizados. Un 429 no es un fallo de red: diga cuánto esperar.
- **ME-REG-UX-01.** Resuelva la tarea en su contexto y conserve filtros, selección y entrada ante un fallo recuperable. Retire pasos y confirmaciones repetidos. Distinga guardar un borrador, registrar y confirmar.

## Qué se dice en pantalla

- **ME-REG-LENGUAJE-01.** Use palabras del trabajo («Responsable», «Gasto»), sin Laravel, QA ni infraestructura. Una referencia técnica aparece solo si sirve para rastrear una operación y la persona tiene permiso.
- **ME-REG-NAVEGACION-01.** Desde un registro se abren los módulos relacionados con su filtro aplicado, visible y fácil de limpiar. La dirección no concede permisos.
- **ME-REG-CERO-01.** Cero, sin resultados, módulo apagado y fallo de consulta son cuatro mensajes. Solo el primero muestra una cifra. Un valor desconocido es «—» o su motivo, nunca 0. Retire las cifras cuando cambie el criterio.
- **ME-REG-DATA-01.** Lo antiguo, lo desconocido y lo pendiente se nombran así. Quien registró un recibo no es el vendedor, y la fecha de registro no es la de confirmación ni la del desembolso.
- **ME-REG-CURRENCY-01.** Se muestra y se exporta `$` sin «COP». Los nombres `_cop` y `formatoCOP` del código se conservan. Prueba: `tests/moneda-visible.mjs`.
- **ME-REG-REFERENCE-01.** La venta se nombra con su folio `V-` y seis dígitos, no con parte del UUID. El folio no es factura, recibo ni referencia bancaria.
- **ME-REG-DRILLDOWN-01.** El desglose de una cifra repite su valor, período y criterio. Si el listado de destino no aplica los mismos filtros, quédese en el agregado.
- **ME-REG-HELP-01.** Cada encabezado operativo lleva `AyudaModulo`: para qué sirve y qué comprobar, sin repetir el título. Abre con clic, toque, Enter y Espacio, y cierra con Escape.
- **ME-REG-ONBOARDING-01.** La bienvenida (`BienvenidaRol`) nombra solo módulos que existen, sale una vez por cuenta y rol, y se guarda en `guias_rol`, no en el navegador. Mi perfil la vuelve a abrir.

## Archivos de Excel

- **ME-REG-EXPORT-01.** El archivo sale de una consulta nueva y autorizada, nunca de datos en memoria ni al reconectar. El servidor fija el máximo y un rechazo no deja archivo parcial. Neutralice fórmulas en texto.
- **ME-REG-EXPORT-02.** Título, encabezados legibles, anchos, autofiltro, período o corte en el nombre y totales. El importe es numérico con formato `$`; un entero que no cabe en un número seguro va como texto. No anuncie lo que la biblioteca no escribe. Pruebas: `tests/finanzas-excel.mjs` y `tests/excel.mjs`.
