# ME-CLOSE-FIN · Cierre técnico de Finanzas

14 de diciembre de 2026, hora de Colombia. F0 planificó, F1 entregó el panel y las consultas, F2 la confirmación de recaudos y F3 los gastos, la conciliación y los informes. F4 auditó el conjunto, corrigió dos defectos reproducibles y dejó el candidato publicado para revisión del propietario. La aceptación humana, la aprobación estética, los equipos físicos y la producción siguen pendientes.

## Checkpoint y ambiente

- Rama `feat/finanzas-base`, un solo worktree. Base con develop: `041a9826f9f70ae74c4353b0beeff75ba9aeb87a`. Inicio de F4: `4adee6d5a04c59c2a509d8f8e1d102e438298e10`, igual en origin.
- Código de la interfaz auditada: `6f4d79e`. El lint queda en el commit siguiente de calidad. El HTML servido tiene SHA-256 `04F9879C3F7CFFE8FEAB6FA4426D5C5164DBBC89BCFB0B909B1F172072FBEA0F`.
- Revisión del propietario: [http://127.0.0.1:5267/comercial/finanzas](http://127.0.0.1:5267/comercial/finanzas), PHP 8067, MySQL 3367, datadir `qa.local/fin-f3/mysql-revision`. Esquema `masterexpress_control_test`, 26 migraciones, 0 pendientes. Flags Comercial, Catálogo, Eventos, Graduandos y Gastos activos. Sesión en base y correo en memoria.
- Las pruebas que escriben usan 3366. La base transaccional limpia es 3369. 3359, 3361, 5261 y 5265 siguen activos y no se modificaron.
- Espacio al empezar F4: C 157,41 GB y D 853,29 GB. F4 no creó bases ni perfiles nuevos. `sw-version.local` quedó ausente.

## Qué se corrigió en F4

| ID | Gravedad | Observado | Corrección | Verificación |
| --- | --- | --- | --- | --- |
| F4-H1 | Media, experiencia | «Recuperar constancia» parecía una consulta y en realidad repetía el POST | El aviso y el botón dicen que se repite el mismo registro: completa el pago si no llegó, o devuelve la misma constancia, sin crear otro | `gastos-c.mjs` de nuevo: F3-27, F3-24, F3-30 y F3-31 PASS |
| F4-H2 | Baja, calidad | `npm run lint` fallaba en bundles de `qa.local/ven08a` por reglas que no son del proyecto | `eslint.config.js` ignora solo `qa.local/**`. El código versionado sigue lintado | `npm run lint` PASS |

No se cambió el Service Worker. La división de una palabra larga del título a 320 px y texto al 200 % se mantiene: el texto sigue legible y no se recorta.

## Matriz FN01–FN32

La evidencia de F1, F2 y F3 sigue en [ME-FINANZAS](../product/ME-FINANZAS.md). F4 no la sustituye. Esta tabla dice qué se reutilizó y qué se volvió a probar sobre el candidato.

| ID | Estado | Base |
| --- | --- | --- |
| FN01–FN11 | REUSED F1 y F2, con FN10 repetido en el circuito F4-35 | Seis cifras coherentes entre Vendedor, Finanzas y Administración |
| FN12–FN16 | REUSED F2 y repetido el flujo de respuesta perdida en `gastos-c` no aplica a recaudos; F3-68 de F3 sigue vigente porque el hook compartido no cambió su contrato de recaudos en F4 | El cambio de F4 no toca `useConfirmacionRecaudo` |
| FN17–FN23 | REUSED F3, más F4-24 para el informe durante un cambio de cuenta y la repetición de la recuperación de pago | F3-58 deja de estar pendiente |
| FN24 | REUSED F2 y F3-33/F3-34. La emulación de red por pestaña vuelve a dejar la apertura en blanco, como ya se registró en F2 | No se declara un frío nuevo |
| FN25 | REUSED y F4-24/F4-25 | Informe y corte retenidos: ningún archivo tras cambiar de cuenta |
| FN26–FN28 | REUSED F3. Lector y equipos físicos NOT TESTED | Contraste 9,22:1 medido en F3 |
| FN29 | REUSED de la medición F3: bandeja 4 consultas, corte 18 y panel 10, iguales con 1 y con 26 gastos. Sin SLA productivo | No se repitió una carga sostenida |
| FN30 | PASS nuevo F4-35 en la base 3366 | Abono, confirmación, gasto y pago sobre la misma venta |
| FN31 | PASS parcial nuevo | Actualización real del Worker de la versión 4 a la 5 conserva el borrador `44444444-4444-4444-8444-444444444444` y la caché solo tiene recursos públicos. Android, iOS y la apertura física NOT TESTED |
| FN32 | NOT TESTED | La checklist de abajo está preparada. No hay aprobación del propietario |

## Controles F4-01 a F4-40

| Control | Estado | Evidencia |
| --- | --- | --- |
| F4-01 Preflight | PASS | HEAD y origin en `4adee6d`, base `041a982`, árbol limpio |
| F4-02 Contraste | PASS | Esta matriz y la de ME-FINANZAS |
| F4-03 a F4-10 Vistas, lenguaje, navegación, responsive, temas y teclado | REUSED F3 | F4 solo cambió el texto de una acción ya medida |
| F4-11 a F4-15 Panel, recaudo, seis cifras, pago y separación | PASS F4-35 y REUSED | La venta de revisión sigue en 500.000 / 200.000 / 120.000 / 80.000 / 380.000 / 300.000 |
| F4-16 y F4-17 Concurrencia | REUSED | Carreras de F2 y F3 en procesos independientes |
| F4-18 Recuperación | PASS | `gastos-c.mjs` sobre el texto nuevo |
| F4-19 a F4-23 Corte, cartera, ámbitos, caja y Excel | REUSED F3 | El contrato no cambió |
| F4-24 Informe y cambio de cuenta | PASS | Respuesta retenida, ingreso de otra cuenta, cero archivos |
| F4-25 Corte y cambio de cuenta | PASS | Igual, entrando como Administración en la otra pestaña |
| F4-26 y F4-27 Permisos y CSRF | REUSED | PHPUnit de F3, 91 pruebas, y F3-32 |
| F4-28 Aislamiento | PASS F4-24/25 y REUSED F3-31 | Sin constancia ni archivo cruzados |
| F4-29 Almacenamiento y frío | REUSED F3-34 y F2 | La emulación por pestaña no sustituye el frío con el origen detenido |
| F4-30 y F4-31 Worker y borrador de Vendedor | PASS | Versión 4 a 5, UUID conservado, caché pública |
| F4-32 Administración | REUSED F3-69 | Reportes y conciliación |
| F4-33 Portales | REUSED de rutas y permisos | Graduando e Institución no recibieron destinos nuevos. Recorrido de portal NOT TESTED de nuevo |
| F4-34 Colaborador e Inventario | PASS de alcance | Siguen en su destino. Inventario no tiene panel. No se añadió nada |
| F4-35 Circuito | PASS | Base 3366, no la de revisión |
| F4-36 Rendimiento | REUSED FN29 | Medición local, sin garantía productiva |
| F4-37 Lint | PASS | `npm run lint` después de ignorar solo `qa.local` |
| F4-38 Documentación | PASS | Este cierre y los documentos canónicos |
| F4-39 Limpieza | PASS | No se borraron datadirs ni la revisión. La marca temporal del Worker se retiró |
| F4-40 Entrega | PASS de preparación | Checklist sin marcar como hecha por el propietario |

## Revisión para el propietario

Desde PowerShell 7, en la raíz del repositorio:

```powershell
pwsh -NoProfile -File .\qa.local\fin-f3\entorno.ps1 Iniciar -Base revision
pwsh -NoProfile -File .\qa.local\fin-f3\acceso.ps1 -Cuenta finanzas
```

La contraseña se copia al portapapeles. Cambia `finanzas` por `finanzas2`, `af`, `multi`, `admin`, `a` o `titular`.

| Cuenta | Para qué sirve | ¿Se puede consumir? |
| --- | --- | --- |
| `f3-titular@example.invalid` | Tu primer ingreso | No la uses para probar pagos. Solo entra una vez si quieres ver el cambio de contraseña |
| `f3-finanzas@example.invalid` | Ana Sol, recorrido principal | Puedes cancelar sin consumir. Confirmar `000184` o pagar «Transporte de equipos» sí los consume |
| `f3-finanzas2@example.invalid` | Eva Luz, segundo operador | Úsala para pagar un gasto que Ana tenga abierto |
| `f3-af@example.invalid` | Teo Mar, gasto propio | No puede pagar «Viáticos de coordinación». No lo consumas |
| `f3-multi@example.invalid` | Isa Luna, Vendedor y Finanzas | Elige el panel. No confirma sus propios recibos |
| `f3-admin@example.invalid` | Carla Montes | Puede editar un gasto todavía pendiente para provocar «El gasto cambió» |
| `f3-a@example.invalid` | Leo Río, Vendedor | No ve Finanzas |

Fecha de referencia: 14 de diciembre de 2026. Después de la medianoche de Bogotá, la actividad de hoy pasa a cero. Estos valores no:

- Venta de Lina Prado, recibo `000184`: 500.000 vendidos, 200.000 registrados, 120.000 confirmados, 80.000 por verificar, saldo 380.000 y máximo 300.000.
- Panel de ese día: 3 recibos por 250.000, 32 gastos por 698.000, 4 ventas con saldo por 1.050.000, caja de hoy 80.000.
- Conciliación del 11 de diciembre: caja −55.000. Solo cartera de ese corte: 150.000.
- Institución 1, evento 1 y ceremonia 1 son Horizonte y Ceremonia Norte. La ceremonia 3 es Altamira.

### Checklist de 15 a 25 minutos

1. Entra con `titular` solo si quieres ver el primer ingreso. Si lo completas, esa cuenta ya no vuelve a pedirlo.
2. Entra con `finanzas`. Revisa tu nombre en el menú y cambia Claro, Oscuro y Sistema.
3. En el panel, abre cada indicador y comprueba que vuelves a la misma población.
4. En Recaudos busca `000184`. Coteja a Lina Prado, transferencia y 80.000.
5. Abre Confirmar recaudo y pulsa Cancelar. El recibo sigue pendiente.
6. Abre Ver venta. Las dos líneas suman 500.000 y las seis cifras coinciden con la tabla.
7. En Gastos, la primera página muestra 25 de 32. Entra a uno y vuelve: la página se conserva.
8. Con `af`, «Viáticos de coordinación» dice que debe registrarlo otra persona.
9. Con `finanzas`, abre «Transporte de equipos», escribe una referencia y cancela el diálogo. Los datos siguen.
10. Si decides registrarlo, la constancia muestra tu nombre, la fecha de pago y la hora. El gasto sale de la lista.
11. Pide a Administración, en otra ventana, que cambie el importe de un gasto que tengas abierto. Al registrarlo verás «El gasto cambió» y el importe anterior.
12. En Conciliación, sin filtros, la caja de hoy es 80.000 mientras siga siendo 14 de diciembre.
13. Pon desde y hasta el 11 de diciembre. La caja es −55.000 y el texto lo explica.
14. Marca Solo cartera. Solo queda el saldo y su criterio. Exporta y abre el archivo.
15. Quita la marca y exporta el corte completo.
16. En Ventas y cartera abre Informe de ventas. El aviso dice que el archivo solo usa las fechas.
17. Entra a Mi perfil desde el menú y regresa.
18. Estrecha la ventana hasta ver el menú móvil y abre Gastos desde ahí.
19. Con `multi`, entra a Vendedor, cambia a Finanzas y comprueba que no aparece la cartera del otro panel.
20. Cierra la sesión. Al volver, no deben quedar cifras de la cuenta anterior.

No marques esta lista como aceptada en nombre del propietario.

## Borrador del PR hacia develop

Título: `feat(finanzas): integra recaudos, gastos, conciliación e informes`

El cuerpo propuesto está en la entrega de F4 de [ME-FINANZAS](../product/ME-FINANZAS.md#entrega-de-me-fin-f4). Abrir el PR no está autorizado por este cierre.

## Dictámenes

| Dictamen | Estado |
| --- | --- |
| Alcance funcional de Finanzas | GO técnico |
| Integridad financiera | GO en los escenarios probados |
| Seguridad y permisos verificados | GO focalizado, no es certificación de la plataforma |
| Recuperación | GO con el límite de la pregunta 30 |
| Integración entre roles | GO del circuito F4-35 y las regresiones reutilizadas |
| Fidelidad visual técnica | GO de las referencias ejercitadas |
| Experiencia verificada | GO del texto de recuperación y de las vistas de F3 |
| Accesibilidad técnica | GO de teclado y contraste en Chrome. Sin certificación |
| PWA en navegador | GO de la actualización y de la caché pública |
| Android, iOS y lector físico | Pendiente |
| Calidad del código | GO. Lint global PASS |
| Regresiones | GO de lo repetido y de lo reutilizado |
| Documentación | GO |
| Preparación técnica para PR | GO documental. El PR no está abierto |
| Aceptación y estética del propietario | Pendiente |
| Producción | No autorizada |

La auditoría posterior del propietario está en [ME-FIN-05](ME-FIN-05.md). El cierre operativo ME-FIN-FINAL y la recuperación de la versión servida están en ese mismo documento. El dictamen de F4 no la sustituye.
