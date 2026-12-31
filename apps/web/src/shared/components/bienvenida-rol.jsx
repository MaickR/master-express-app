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
    modulos: ['Pagos que avisan los graduandos en su portal', 'Recaudos por verificar y su historial', 'Ventas y cartera', 'Gastos pendientes de pago', 'Conciliación y sus archivos'],
  },
  vendedor: {
    titulo: 'Vendedor',
    proposito: 'Vendes paquetes a los graduandos que te asignaron. Si te quedas sin internet, prepara la venta y envíala después.',
    modulos: ['Tus ceremonias y tus graduandos', 'Ventas de uno o varios paquetes', 'Abonos y operaciones pendientes'],
  },
  administrador: {
    titulo: 'Administración',
    proposito: 'Desde aquí organizas toda la operación: las graduaciones, las personas, los paquetes y el equipo.',
    modulos: ['Cuentas y roles', 'Instituciones, eventos y ceremonias', 'Graduandos y paquetes', 'Fotos, envíos y mensajes de los graduandos', 'Medios de pago y pagos avisados', 'Gastos e informes'],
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
    modulos: ['Ceremonias: qué se necesita y quiénes están inscritos', 'Producción: elaboración, bordados y listas', 'Bodega: cuántas prendas hay, qué salió y qué volvió'],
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
        : <ul className="list-disc space-y-1 pl-5 text-sm">{guia.modulos.map(item => <li key={item}>{item}</li>)}</ul>}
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
  'concesiones-taller': ['Acceso de Taller', 'Aquí decides qué ceremonias puede ver y preparar cada persona de Taller.', ['Elige a la persona y las ceremonias.', 'Puedes quitar el acceso cuando quieras.']],
  'ubicaciones-admin-taller': ['Lugares de la bodega', 'Los lugares donde se guardan las prendas y quién puede usarlos.', ['Crea el lugar.', 'Dale acceso a la persona de Taller que lo maneja.']],
  'inventario-admin-taller': ['Inventario de Taller', 'Cuántas prendas hay, dónde están y qué ha entrado o salido.', ['Usa los filtros para encontrar una prenda.', 'Taller anota las entradas y las salidas.']],
  // Finanzas
  'panel-finanzas': ['Inicio', 'Lo que tienes por hacer y el dinero que se movió hoy.', ['Empieza por lo urgente en «Pendientes de atención».', 'Toca una cifra para ver de dónde sale.']],
  'pagos-por-verificar': ['Pagos por verificar', 'Pagos que los graduandos dicen que hicieron. Cuentan como dinero recibido cuando tú los confirmas.', ['Abre el pago y mira el comprobante.', 'Búscalo en el banco y compara el valor.', 'Confírmalo o dile al graduando qué falta.']],
  recaudos: ['Recaudos', 'Los pagos que registraron los vendedores con un recibo.', ['Compara el recibo con el dinero que llegó: número, valor y medio de pago.', 'Si coincide, confírmalo. Otra persona debe confirmar los que registraste tú.']],
  'ventas-finanzas': ['Ventas y cartera', 'Cada venta, quién la hizo, cuánto se ha pagado y cuánto falta por cobrar.', ['Busca al graduando o usa los filtros.', 'Abre la venta para ver sus pagos. El saldo baja cuando se confirma un pago.']],
  'gastos-finanzas': ['Gastos', 'Los gastos que registró Administración y que falta pagar.', ['Abre el gasto y registra el pago cuando salga el dinero.', 'En «Mis pagos registrados» ves los que ya anotaste.']],
  'pago-gasto': ['Registrar pago', 'Aquí anotas que un gasto ya se pagó.', ['Escribe el día en que salió el dinero y cómo se pagó.', 'Revisa el valor antes de guardar.']],
  conciliacion: ['Conciliación', 'Compara lo que se vendió, lo que entró y lo que se gastó en las fechas que elijas.', ['Elige las fechas. Si quieres, también una institución o una ceremonia.', 'Mira las cifras y descarga el archivo si lo necesitas.']],
  'informe-ventas': ['Informe de ventas', 'Un archivo de Excel con las ventas de las fechas que elijas.', ['Elige las fechas y toca descargar.', 'Si son más de 1.000 ventas, descárgalas por partes.']],
  caja: ['Indicadores principales', 'El dinero que entró, el que salió y la diferencia entre los dos en estas fechas.', ['Si el resultado es negativo, se pagó más de lo que entró.']],
  'corte-ventas': ['Ventas y recaudos', 'Lo que se vendió en estas fechas, lo que los graduandos ya pagaron y lo que falta por confirmar.'],
  'corte-cartera': ['Cartera', 'Lo que los graduandos todavía deben de todas las ventas hasta la fecha final. Lo de ceremonias canceladas se muestra aparte.'],
  'corte-gastos': ['Gastos', 'Los gastos registrados en estas fechas, los que se anularon y los que falta pagar.'],
  // Vendedor
  'panel-vendedor': ['Inicio', 'Cómo van tus ventas, tus próximas ceremonias y lo que tienes pendiente.', ['Toca una cifra para ver su lista.', 'Toca «Registrar venta» para vender.']],
  ceremonias: ['Ceremonias', 'Las ceremonias que te asignaron, las que vienen y las que ya pasaron.', ['Abre una para ver la fecha, la hora, el lugar y sus graduandos.']],
  'graduandos-vendedor': ['Graduandos', 'Las personas a las que puedes venderles.', ['Busca por nombre o elige una ceremonia.', 'Antes de vender, revisa que sea la persona y la ceremonia correctas.']],
  catalogo: ['Catálogo de paquetes', 'Los paquetes que puedes ofrecer, lo que trae cada uno y su precio.', ['Abre un paquete para ver todo lo que incluye.']],
  'ventas-vendedor': ['Ventas y recibos', 'Aquí vendes y ves lo que ya vendiste.', ['Toca «Registrar venta», elige al graduando y los paquetes.', 'El primer pago es de la mitad en adelante; el segundo completa el total.', 'Abre una venta para agregar el pago que falta o ver sus recibos.']],
  'pendientes-vendedor': ['Operaciones pendientes', 'Lo que guardaste en este equipo y todavía no se ha enviado.', ['Termina las ventas que dejaste a medias.', 'Cuando tengas internet, envía las que faltan.']],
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
  'panel-taller': ['Hoy', 'Las prendas que tienes que hacer, entregar o recibir.', ['Toca el botón de una tarea para hacerla.', 'Toca una cifra para ver solo esas tareas.']],
  'produccion-taller': ['Producción', 'Las prendas que se están haciendo y cómo va cada una.', ['Abre un trabajo y anota cuántas empezaste o terminaste.', 'Cuando estén listas, entrégalas desde su ceremonia.']],
  'avance-taller': ['Anotar avance', 'Aquí dices cuántas prendas empezaste o terminaste.', ['Escribe solo las de ahora, no el total.']],
  'prendas-taller': ['Prendas', 'La lista de prendas que se pueden pedir para una ceremonia.', ['Agrega una prenda nueva.', 'Si ya no se usa, toca «Dejar de usar». Puedes volver a usarla después.']],
  'ceremonias-taller': ['Ceremonias', 'Las graduaciones para las que preparas prendas.', ['Busca por institución, nombre, fecha o sede.', 'Ábrela para ver qué prendas necesita.']],
  'graduandos-taller': ['La ceremonia', 'Qué prendas necesita esta ceremonia y para quién son.', ['Mira qué falta por hacer, entregar o recibir.', 'Busca a un graduando para ver sus prendas.']],
  'existencias-taller': ['Existencias', 'Cuántas prendas hay en la bodega y cuántas están prestadas.', ['«Para usar» son las que están buenas y libres.', 'Abre una prenda para anotar las que llegan o corregir la cuenta.']],
  'historial-taller': ['Historial', 'Todo lo que entró, salió o volvió a la bodega, con la hora y la persona que lo anotó.', ['Si algo quedó mal, abre la prenda en Existencias y toca «No cuadran las cuentas».']],
  'prendas-ceremonia-taller': ['Entregar y recibir', 'Aquí anotas las prendas que salen para la ceremonia y las que vuelven.', ['Toca «Entregar» o «Prestar», revisa la cantidad y confirma.', 'Cuando vuelva lo prestado, toca «Recibir».']],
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
