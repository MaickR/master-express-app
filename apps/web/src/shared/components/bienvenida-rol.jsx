import { useRef, useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

const guias = {
  finanzas: {
    titulo: 'Finanzas',
    proposito: 'Confirmas el dinero que llega, registras el pago de los gastos y ves cuánto falta por cobrar.',
    modulos: ['Pagos que avisan los graduandos en su portal', 'Recaudos de cada vendedor', 'Ventas y cartera', 'Gastos por pagar', 'Cuentas: lo que entró, lo que salió y lo que nos deben'],
  },
  vendedor: {
    titulo: 'Vendedor',
    proposito: 'Vendes paquetes a los graduandos que te asignaron. Si te quedas sin internet, sigue vendiendo: se envía cuando vuelva.',
    modulos: ['Vender a una persona o a varias a la vez', 'Tus ceremonias y tus graduandos', 'Ventas, saldos por cobrar y recibos', 'Lo que quedó sin enviar cuando no había internet'],
  },
  administrador: {
    titulo: 'Administración',
    proposito: 'Desde aquí organizas toda la operación: las graduaciones, las personas, los paquetes y el equipo.',
    modulos: ['Cuentas y roles', 'Instituciones, eventos y ceremonias', 'Graduandos y paquetes', 'Fotos, envíos y mensajes de los graduandos', 'Prendas de cada ceremonia y bodega', 'Medios de pago y pagos avisados', 'Gastos e informes'],
  },
  colaborador: {
    titulo: 'Colaborador',
    proposito: 'Registras graduandos y consultas los que ya registraste.',
    modulos: ['Mis graduandos', 'Registrar graduando'],
  },
  graduando: {
    titulo: 'Graduando',
    proposito: 'Este es el lugar de tu graduación con Master Express.',
    modulos: ['Inicio: fecha, hora y lugar de tu ceremonia', 'Mis fotos: para verlas, descargarlas y pedir las impresas', 'Mis paquetes: lo que tienes, lo que puedes comprar y tus pagos', 'Mi cuenta: tu correo, tu contraseña y tus datos', 'Ayuda: escríbenos y mira lo que respondemos'],
  },
  institucion: {
    titulo: 'Institución',
    proposito: 'Aquí preparas tus graduaciones con Master Express. Son tres pasos:',
    pasos: [
      ['Pide', 'Dinos la fecha, las ceremonias y qué necesitan. Master Express revisa y te responde.'],
      ['Sube el listado', 'Cuando la graduación esté programada, sube tus graduandos en Excel o uno por uno.'],
      ['Confirma', 'Con el listado completo, confírmalo. En Inicio siempre ves lo que falta.'],
    ],
  },
  inventario: {
    titulo: 'Taller',
    proposito: 'Preparas las prendas de cada ceremonia y llevas la cuenta de lo que sale y lo que vuelve.',
    modulos: ['Inicio: lo que tienes que hacer hoy', 'Ceremonias: qué prendas lleva cada una', 'Producción: las que se hacen aquí', 'Entregas: lo que sale y lo que vuelve', 'Bodega: cuántas prendas hay'],
  },
};

export const rolesConGuia = Object.keys(guias);

/** Guarda la guía de la cuenta y el rol que la abrieron. El servidor rechaza la solicitud si la sesión ya es de otra cuenta. */
async function guardarGuia(cuenta, rol) {
  await solicitar('/sanctum/csrf-cookie', AbortSignal.timeout(8000));
  await solicitar('/api/mi-perfil/guia', AbortSignal.timeout(8000), { rol, cuenta });
}

export function BienvenidaRol({ codigo, identidad, voluntaria = false, alCerrar, restaurar }) {
  const { actualizarIdentidad } = useSesion();
  const conocida = identidad?.guias_vistas?.includes(codigo);
  const [abierta, setAbierta] = useState(voluntaria || (!identidad?.cambio_clave_pendiente && !conocida));
  const cerrado = useRef(false);
  const guia = guias[codigo];
  if (!guia || !abierta) return null;
  function cerrar() {
    if (cerrado.current) return;
    cerrado.current = true;
    setAbierta(false);
    alCerrar?.();
    const destino = restaurar;
    queueMicrotask(() => (document.getElementById(destino) ?? document.querySelector('[data-titulo-operativo]'))?.focus());
    // El panel ya está disponible. Si el registro falla, la guía se ofrecerá en el próximo ingreso.
    if (!conocida && identidad?.id) {
      guardarGuia(identidad.id, codigo).then(() => actualizarIdentidad(), () => undefined);
    }
  }
  const nombre = identidad?.nombre?.trim();
  return <Dialog open={abierta} onOpenChange={valor => { if (!valor) cerrar(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-auto">
      <DialogHeader>
        <DialogTitle>{nombre ? `Hola, ${nombre}` : 'Hola'}</DialogTitle>
        <DialogDescription>{guia.proposito}</DialogDescription>
      </DialogHeader>
      {guia.pasos ? <ol className="grid gap-4">{guia.pasos.map(([paso, detalle], indice) => <li key={paso} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-base">
        <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-[hsl(var(--primary-suave))] font-heading font-bold text-[hsl(var(--primary-suave-foreground))]">{indice + 1}</span>
        <span><strong className="block">{paso}</strong>{detalle}</span>
      </li>)}</ol>
        : <ul className="list-disc space-y-1 pl-5 text-base">{guia.modulos.map(item => <li key={item}>{item}</li>)}</ul>}
      <Button className="min-h-11" onClick={cerrar}>Comenzar</Button>
    </DialogContent>
  </Dialog>;
}

/**
 * Lo que dice el símbolo «?»: para qué sirve la pantalla y qué se hace en ella, con las palabras de sus botones.
 * Nada de lo que el rol no puede hacer, ni de cómo funciona por dentro. Cada una: título, para qué sirve y hasta tres pasos.
 */
const ayudas = {
  // Administración
  'panel-admin': ['Inicio', 'Un resumen de cómo va la operación hoy.', ['Toca una cifra para ver su detalle.', 'En «Pendientes de atención» está lo que falta por resolver, primero lo urgente.']],
  eventos: ['Eventos y ceremonias', 'Aquí programas las graduaciones de cada institución. Un evento es el día; puede tener una o varias ceremonias.', ['Crea el evento con su fecha, su lugar y sus ceremonias.', 'Ábrelo para ver los detalles, cambiarlo o cancelarlo.']],
  solicitudes: ['Solicitudes de instituciones', 'Aquí llega lo que piden las instituciones: una cuenta nueva, una graduación o un cambio.', ['Abre la solicitud y léela.', 'Apruébala, no la apruebes o pide el dato que falta. La institución ve tu respuesta.']],
  instituciones: ['Instituciones', 'Los colegios y universidades con los que trabajas.', ['Búscala por nombre o NIT antes de crear una nueva.', 'Ábrela para agregar sedes o invitar a la persona que la representa.']],
  asignaciones: ['Asignaciones de vendedores', 'Aquí decides qué vendedor atiende a cada ceremonia o a cada graduando.', ['Elige la ceremonia o los graduandos.', 'Elige el vendedor y guarda. Desde ese momento puede venderles.']],
  'graduandos-admin': ['Graduandos e inscripciones', 'Todas las personas que se gradúan y la ceremonia de cada una.', ['Búscala por nombre o documento.', 'Ábrela para ver o corregir sus datos.']],
  'graduandos-por-unir': ['Graduandos por unir', 'Personas que crearon su cuenta y cuyos datos no son iguales a los del listado de su institución. Tú decides si son la misma persona.', ['Compara los dos lados de la tarjeta.', 'Si es la misma persona, toca «Unir» y podrá ver su graduación, sus fotos y sus pagos.', 'Si no lo es, descártala.']],
  vinculacion: ['Cuentas de acceso', 'Aquí conectas la cuenta con la que entra un graduando y su registro en una ceremonia. Sin esa conexión no ve su graduación.', ['Elige al graduando.', 'Elige su cuenta y confirma que es la misma persona.']],
  'fotos-admin': ['Fotos', 'Aquí subes las fotos de grado y las entregas a cada graduando.', ['Elige la ceremonia y la persona, y sube sus fotos.', 'Míralas y toca «Publicar». Solo entonces el graduando las ve.']],
  'envios-admin': ['Envíos', 'Las fotos impresas que ya están pagadas y hay que entregar.', ['Revisa la dirección que escribió el graduando.', 'Márcalo como enviado cuando salga y como entregado cuando llegue.']],
  'mensajes-admin': ['Mensajes', 'Lo que escriben los graduandos cuando necesitan ayuda. Primero sale quien lleva más tiempo esperando.', ['Ábrelo y toca «Responder» para contestar.', 'Cuando quede resuelto, márcalo para cerrarlo.']],
  paquetes: ['Paquetes', 'Lo que se vende a los graduandos: qué trae cada paquete y cuánto cuesta.', ['Crea o edita un paquete con su precio y su contenido.', 'Decide si también se puede comprar desde el portal del graduando.', 'Un precio nuevo vale para las próximas ventas.']],
  'medios-de-pago': ['Medios de pago', 'Las formas de pagar que ve el graduando cuando toca «Pagar».', ['Agrega el QR, la cuenta, el enlace o el número de WhatsApp.', 'Compara el número y el titular con los del banco antes de guardar.']],
  'pagos-avisados': ['Pagos avisados', 'Los pagos que los graduandos dicen que hicieron, con su comprobante.', ['Ábrelo para ver el comprobante y en qué va.', 'Finanzas los busca en el banco y los responde.']],
  'gastos-admin': ['Gastos', 'Lo que gasta la empresa en la operación.', ['Registra un gasto con su valor y su categoría.', 'Ábrelo para corregirlo o anularlo mientras no esté pagado.']],
  'resumen-financiero': ['Resumen financiero', 'El dinero de la operación en las fechas que elijas: lo vendido, lo que ya entró, lo que falta por cobrar y lo gastado.', ['Elige las fechas.', 'Toca una cifra para ver de dónde sale.']],
  'cuentas-internas': ['Cuentas internas', 'Las personas del equipo que entran a la aplicación.', ['Crea la cuenta, elige su rol y entrégale la contraseña temporal en privado.', 'Desde cada cuenta puedes cambiar el rol, suspenderla o ayudarle a entrar otra vez.']],
  reportes: ['Reportes', 'Aquí descargas la información de la operación en Excel o PDF.', ['Elige el reporte y las fechas.', 'Revisa el resultado y toca descargar.']],
  'pedidos-taller': ['Pedidos de prendas', 'Primero pide las prendas de una ceremonia. Después sigue aquí mismo cuántas están listas.', ['En «Falta pedir», toca «Pedir prendas».', 'En «En Taller» ves cómo va cada pedido. Toca «Ver pedido» para cambiarlo.']],
  'pedir-prendas': ['Pedir prendas', 'Marca qué prenda lleva cada graduando. Si todavía no hay listado, pide por cantidad. Al enviarlo, Taller lo ve de inmediato.', ['Con «A todos» marcas a toda la lista. Con «Mostrar» la acortas.', 'En «El pedido» ves si alcanzan las guardadas.', 'Toca «Enviar a Taller». Después lo puedes cambiar.']],
  'produccion-admin-taller': ['Producción', 'Muestra cuántas prendas ha terminado Taller y si va a tiempo para cada ceremonia.', ['Toca «Ver pedido» para ver qué se pidió.']],
  'bodega-admin-taller': ['Bodega', 'Las prendas que hay y las que ya están pedidas para una ceremonia.', ['Toca «Corregir conteo» si las prendas guardadas no coinciden con lo que dice aquí.', 'Toca «Agregar prenda» para empezar a pedir una nueva.']],
  'prendas-de-paquetes': ['En los paquetes', 'Algunos paquetes traen una prenda. Aquí dices cuál es, para saber quién la compró.', ['Elige qué es cada producto. Se guarda solo.', 'Si es otra cosa, elige «No es una prenda».']],
  'lugares-admin-taller': ['Lugares de la bodega', 'Los lugares donde se guardan las prendas.', ['Escribe el nombre y toca «Agregar lugar».', 'Si uno ya no se usa, toca «Dejar de usar».']],
  'movimientos-admin-taller': ['Entradas y salidas', 'Todo lo que entró, salió o volvió, y quién lo anotó. Lo más reciente sale primero.', ['Usa «Qué pasó» para ver solo una cosa, como las que se perdieron.']],
  'personas-taller': ['Personas de Taller', 'Quien ve todos los pedidos no necesita permiso para cada ceremonia.', ['Toca «Limitar ceremonias» para que alguien vea solo las que elijas.', 'Toca «Que vea todos» para quitar el límite.']],
  // Finanzas
  'panel-finanzas': ['Inicio', 'Lo que tienes por hacer y el dinero que se movió hoy.', ['Empieza por lo urgente en «Pendientes de atención».', 'Toca una cifra para ver de dónde sale.']],
  'pagos-por-verificar': ['Pagos por verificar', 'Pagos que los graduandos dicen que hicieron. Cuentan como dinero recibido cuando tú los confirmas.', ['Abre el pago y compara el comprobante con lo que ves en el banco.', 'Si llegó, escribe el valor y toca «Sí llegó».', 'Si falta algo, pídeselo o escríbele por WhatsApp.']],
  recaudos: ['Recaudos', 'El dinero que recibieron los vendedores y que tú compruebas.', ['Elige un vendedor y compara sus recibos con lo que entregó.', 'Marca los que coinciden y toca «Confirmar».', 'Si algo no cuadra, abre el recibo y toca «No coincide»: el vendedor lo corrige.']],
  'ventas-finanzas': ['Ventas y cartera', 'Cada venta: cuánto vale, cuánto se recibió y cuánto falta.', ['Busca al graduando o usa los filtros.', 'Abre la venta para ver sus recibos o recordarle el saldo por WhatsApp.']],
  'gastos-finanzas': ['Gastos', 'Los gastos que registró Administración y que falta pagar.', ['Toca «Registrar pago» cuando el dinero ya haya salido.', 'En «Mis pagos registrados» ves los que ya anotaste.']],
  'pago-gasto': ['Registrar pago', 'Aquí anotas que un gasto ya se pagó.', ['Escribe el día en que salió el dinero y cómo se pagó.', 'Revisa el valor antes de guardar.']],
  conciliacion: ['Cuentas', 'Cuánto entró, cuánto salió y cuánto nos deben en las fechas que elijas.', ['Elige el período. Si quieres, también una institución o una ceremonia.', 'Toca una línea con flecha para ver los movimientos que la forman.', 'Descárgalo en Excel si lo necesitas.']],
  'informe-ventas': ['Informe de ventas', 'Un archivo de Excel con las ventas de las fechas que elijas.', ['Elige las fechas y toca descargar.', 'Si son más de 1.000 ventas, descárgalas por partes.']],
  caja: ['El dinero que entró', 'Los recibos que Finanzas confirmó en estas fechas, según cómo pagaron. Lo que falta por confirmar no suma.'],
  'corte-ventas': ['Lo que se vendió', 'El valor de las ventas hechas en estas fechas, aunque todavía no estén pagadas.'],
  'corte-cartera': ['Lo que nos deben', 'Lo que falta por pagar de todas las ventas hasta la fecha final. Lo de ceremonias canceladas va aparte.'],
  'corte-gastos': ['El dinero que salió', 'Los gastos pagados en estas fechas, y los que se registraron según su categoría.'],
  // Vendedor
  'panel-vendedor': ['Inicio', 'Cómo van tus ventas y qué te falta por hacer. Solo cuenta lo que vendiste tú.', ['Empieza por lo urgente en «Pendientes de atención».', 'Toca una cifra para ver de dónde sale.', 'Toca «Vender» para hacer una venta.']],
  ceremonias: ['Ceremonias', 'Las ceremonias que te asignaron y cuántas personas ya compraron en cada una.', ['Toca «Vender» para venderles a sus graduandos.', 'Toca «Graduandos» para ver la lista completa.', 'Para ver las que ya pasaron, usa el filtro «Cuáles ver».']],
  'graduandos-vendedor': ['Graduandos', 'Las personas a las que puedes venderles y si ya compraron, deben o pagaron.', ['Busca por nombre o documento, o elige una ceremonia.', 'Toca «Vender» o «Cobrar» en la persona.', 'Si alguien no está, usa «Registrar graduando». Te avisamos si ya hay una persona parecida.']],
  catalogo: ['Paquetes', 'Lo que puedes ofrecer: qué trae cada paquete, cuánto cuesta y con cuánto se aparta.', ['Toca «Ver todo» para explicárselo al graduando.', 'Toca «Vender este» para empezar una venta con ese paquete.']],
  vender: ['Vender', 'Aquí haces una venta, a una persona o a varias a la vez.', ['Elige la ceremonia y marca a las personas. Si alguien no está, toca «No está en la lista».', 'Elige qué lleva cada una y cuánto paga hoy: nada, la mitad, todo u otro valor.', 'Revisa y toca «Registrar venta».']],
  'recibos-vendedor': ['Recibos', 'Cada pago que recibiste, con su número y si Finanzas ya lo confirmó.', ['Toca «Ver recibo» para guardarlo como imagen o enviarlo por WhatsApp.', 'Si dice «Por corregir», revisa el número, el valor o la forma de pago y guarda la corrección.']],
  'ventas-vendedor': ['Ventas y saldos', 'Todo lo que vendiste, quién debe y cuánto le falta.', ['Toca «Cobrar» cuando alguien complete su pago.', 'Abre una venta para ver sus recibos o recordarle el saldo por WhatsApp.', 'Una venta sin pagos se puede anular con un motivo.']],
  'pendientes-vendedor': ['Sin enviar', 'Las ventas y los pagos que están solo en este equipo.', ['Con internet se envían solos. Si alguno sigue aquí, toca «Enviar ahora».', 'Si dice «Por corregir», ábrelo y arregla el dato que falta.']],
  // Graduando
  'portal-graduando': ['Inicio', 'Tu ceremonia y lo que sigue.', ['Mira la fecha, la hora y el lugar.', 'Si algo cambia, te lo mostramos aquí. Toca «Entendido» cuando lo leas.']],
  'compra-graduando': ['Mis paquetes', 'Lo que compraste y lo que puedes comprar.', ['Elige un paquete y toca «Pagar». Puedes pagar la mitad o todo.', 'Avísanos con el comprobante. El saldo baja cuando encontramos tu pago.']],
  'fotos-graduando': ['Mis fotos', 'Tus fotos de grado.', ['Cuando completes el pago puedes descargarlas.', 'Si tu paquete trae fotos impresas, escribe a dónde las enviamos.']],
  'ayuda-graduando': ['Ayuda', 'Escríbenos si necesitas algo.', ['Elige el tema y cuéntanos.', 'Te respondemos aquí mismo.']],
  // Institución
  'portal-institucion': ['Inicio', 'Tu próxima graduación y lo que falta por hacer.', ['Toca un pendiente para ir directo a resolverlo.']],
  'graduaciones-institucion': ['Graduaciones', 'Una graduación es el día. Cada acto de ese día es una ceremonia.', ['Abre una para ver sus detalles y sus graduandos.', 'Las que dicen «En revisión» esperan la respuesta de Master Express.']],
  'pedir-graduacion': ['Pedir una graduación', 'Son cuatro pasos cortos.', ['Si te falta un dato, guarda y sigue después.', 'La fecha queda firme cuando Master Express la apruebe.']],
  'graduandos-institucion': ['Graduandos', 'Las personas de tus listados.', ['Busca a alguien o elige una ceremonia.', 'Si dice «Falta documento», ábrela y complétalo.']],
  'subir-listado': ['Subir el listado', 'Sube tu archivo de Excel tal como lo tienes.', ['Elige el archivo y dinos qué hay en cada columna.', 'Revisa cada fila antes de guardar.', 'Si subes otro archivo, no se borra a nadie ni se repite a quien ya está.']],
  'solicitudes-institucion': ['Solicitudes', 'Lo que has pedido y lo que respondió Master Express.', ['Empieza por las que dicen «Te toca responder».']],
  'mi-institucion': ['Mi institución', 'Los datos de tu institución, sus sedes y quién la representa.', ['El representante principal puede agregar sedes y proponer a otra persona.']],
  // Taller
  'inicio-taller': ['Inicio', 'Lo que tienes que hacer hoy. Lo más urgente sale primero.', ['Toca una cifra para ver esas tareas.', 'Toca el botón de una tarea para hacerla.']],
  'proximas-taller': ['Próximas ceremonias', 'Las ceremonias con prendas pedidas y lo que le falta a cada una.', ['Toca el botón de una ceremonia para abrirla.']],
  'pasadas-taller': ['Ceremonias pasadas', 'Las que ya se hicieron.', ['Si falta algo por volver, ábrela y toca «Recibir».']],
  'ficha-taller': ['Una ceremonia', 'Arriba está lo que falta de cada prenda. Abajo, qué lleva cada graduando.', ['Cada prenda tiene un solo botón con lo que sigue.']],
  'por-hacer-taller': ['Por hacer', 'Las prendas que se hacen en Taller.', ['Cuando termines, toca «Anotar terminadas» y escribe cuántas.', 'No hace falta anotar cuándo empezaste.']],
  'terminadas-taller': ['Terminadas', 'Las que ya están hechas.', ['Si te equivocaste en la cantidad, toca «Corregir».']],
  'por-entregar-taller': ['Por entregar', 'Las ceremonias con prendas completas.', ['Toca «Entregar», escribe quién las recibe y guarda.', 'Lo que falte se entrega otro día.']],
  'por-recibir-taller': ['Por recibir', 'Las prendas prestadas que faltan por volver.', ['Si volvieron todas y bien, es un solo toque.', 'Si no, anota cuántas volvieron dañadas o se perdieron.']],
  'guardadas-taller': ['Prendas guardadas', 'Cuántas hay de cada prenda en la bodega.', ['Con «Cambiar» anotas las que llegaron, cuentas de nuevo o apartas las dañadas.']],
  'danadas-taller': ['Dañadas', 'Estas no se pueden prestar ni entregar.', ['«Ya se arregló» las vuelve a contar para usar.', '«Dar de baja» las saca de la cuenta para siempre.']],
  'movimientos-taller': ['Entradas y salidas', 'Todo lo que entró, salió o volvió, y quién lo anotó.', ['Usa «Qué pasó» para ver solo una cosa.']],
  'lista-prendas-taller': ['Lista de prendas', 'Las prendas y los materiales que se usan en Taller.', ['Si una ya no se usa, toca «Dejar de usar». Puedes volver a usarla después.']],
};

export function AyudaModulo({ id }) {
  const item = ayudas[id];
  if (!item) return null;
  const [nombre, para, pasos = []] = item;
  return <AyudaContextual nombre={'Ayuda: ' + nombre}>
    <p className="font-heading text-base font-semibold">{nombre}</p>
    <p>{para}</p>
    {pasos.length > 0 && <ul className="space-y-1.5">{pasos.map(paso => <li key={paso} className="flex gap-2">
      <span aria-hidden="true" className="mt-[.45em] size-1.5 shrink-0 rounded-full bg-primary" /><span>{paso}</span>
    </li>)}</ul>}
  </AyudaContextual>;
}

export function AyudaContextual({ nombre, children }) {
  return <Popover>
    <PopoverTrigger asChild>
      <button type="button" data-ayuda aria-label={nombre} className="relative ms-2.5 inline-grid !size-6 !min-h-0 shrink-0 place-items-center align-middle rounded-md text-muted-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring before:absolute before:left-1/2 before:top-1/2 before:size-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']">
        <CircleHelp aria-hidden className="size-4" />
      </button>
    </PopoverTrigger>
    <PopoverContent align="end" collisionPadding={8}
      className="max-h-[min(70dvh,32rem)] w-[min(20rem,calc(100vw-1rem))] space-y-2 overflow-y-auto text-sm [overflow-wrap:anywhere]">{children}</PopoverContent>
  </Popover>;
}
