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
    proposito: 'Compruebas el dinero recibido, registras el pago de gastos ya creados y consultas la caja y la cartera.',
    modulos: ['Pagos que avisan los graduandos en su portal', 'Recaudos por verificar y su historial', 'Ventas y cartera', 'Gastos pendientes de pago', 'Conciliación y sus archivos'],
  },
  vendedor: {
    titulo: 'Vendedor',
    proposito: 'Registras ventas y abonos de los graduandos que tienes asignados. Sin conexión puedes preparar la venta y enviarla al recuperarla.',
    modulos: ['Ceremonias y graduandos de tu ámbito', 'Ventas de uno o varios paquetes', 'Abonos y operaciones pendientes'],
  },
  administrador: {
    titulo: 'Administración',
    proposito: 'Administras cuentas, programación, catálogo y gastos. No confirmas recaudos ni registras el pago de un gasto.',
    modulos: ['Cuentas y roles', 'Instituciones, eventos y ceremonias', 'Graduandos y paquetes', 'Fotos, envíos y mensajes de los graduandos', 'Medios de pago y pagos avisados', 'Gastos e informes'],
  },
  colaborador: {
    titulo: 'Colaborador',
    proposito: 'Consultas tus graduandos y registras uno nuevo. No administras dinero ni cuentas.',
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
    proposito: 'Preparas las prendas de las ceremonias que Administración te autorizó y controlas lo que entra y sale.',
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

const ayudas = {
  'panel-finanzas': ['Ayuda del panel principal', 'Muestra lo que debes atender y el movimiento de hoy en tu ámbito.', 'Comprueba la hora de la consulta antes de usar una cifra.'],
  recaudos: ['Ayuda de recaudos', 'Reúnes los recibos por verificar, los confirmados y el historial. Quien registró el recibo puede no ser el vendedor de la venta.', 'Coteja serie, referencia, valor y medio antes de confirmar. No confirmes un recibo que registraste tú.'],
  'ventas-finanzas': ['Ayuda de ventas y cartera', 'Consultas cada venta con su vendedor, lo vendido y lo que falta por cobrar.', 'El saldo descuenta solo el recaudo ya confirmado.'],
  'gastos-finanzas': ['Ayuda de gastos', 'Registras el pago de gastos creados por otra cuenta.', 'En Mis pagos registrados consultas solo las constancias de tu cuenta. No pagues un gasto propio ni uno cuyo valor cambió.'],
  'pago-gasto': ['Ayuda del registro de pago', 'Dejas constancia del desembolso ya realizado.', 'La fecha efectiva puede ser distinta del momento en que guardas la constancia.'],
  conciliacion: ['Ayuda de conciliación', 'Comparas ventas, recaudos y gastos de un período con la cartera al corte.', 'Institución, evento y ceremonia son filtros opcionales. El resultado de caja no es utilidad, saldo bancario ni efectivo físico.'],
  'informe-ventas': ['Ayuda del informe de ventas', 'Descargas las ventas del período, hasta mil por archivo.', 'El archivo usa las fechas de venta. Los demás filtros de la lista no viajan al archivo.'],
  caja: ['Ayuda del resultado de caja', 'Resta los gastos pagados en el período al recaudo confirmado del mismo período.', 'Un valor negativo significa que los pagos superaron ese recaudo.'],
  'corte-ventas': ['Ayuda de ventas y recaudos', 'Separa lo vendido, lo abonado y lo que sigue sin confirmar al corte.', 'Un abono registrado todavía no es recaudo confirmado.'],
  'corte-cartera': ['Ayuda de la cartera', 'Suma el saldo de todas las ventas hasta el corte, incluidas las anteriores al período. Lo de ceremonias canceladas va aparte y no suma.', 'No es el recaudo del día ni el efectivo en caja.'],
  'corte-gastos': ['Ayuda del control de gastos', 'Agrupa vigentes, anulados y pendientes según la fecha del gasto y el corte.', 'Los pagados del período ya aparecen en los indicadores principales.'],
  'panel-vendedor': ['Ayuda del panel de vendedor', 'Reúnes ceremonias, graduandos y el estado de tus ventas.', 'Prepara la venta con la inscripción y los paquetes que te corresponden.'],
  ceremonias: ['Ayuda de ceremonias', 'Consultas la programación vigente y el historial de tu ámbito.', 'Una ceremonia cancelada no admite una venta nueva.'],
  'graduandos-vendedor': ['Ayuda de graduandos', 'Ves las inscripciones que puedes atender.', 'Confirma la persona y la ceremonia antes de vender.'],
  catalogo: ['Ayuda del catálogo', 'Consultas los paquetes y precios que puedes ofrecer.', 'El precio de una venta ya hecha no cambia si luego cambia el catálogo.'],
  'ventas-vendedor': ['Ayuda de ventas', 'Registras ventas y abonos, y consultas su saldo.', 'El primer pago va desde la mitad hasta el total; después, solo el saldo completo. Un paquete no se repite para la misma persona y ceremonia.'],
  'panel-admin': ['Ayuda del panel de administración', 'Ves el estado de la operación y abres los pendientes de tu rol.', 'Administración no confirma recaudos ni registra el pago de un gasto.'],
  'pendientes-vendedor': ['Ayuda de operaciones pendientes', 'Separa los borradores de este dispositivo de los envíos que esperan respuesta.', 'Recuperar un envío usa la misma operación: no crea otra venta ni otro abono.'],
  'cuentas-internas': ['Ayuda de cuentas internas', 'Creas cuentas del personal, asignas su rol y administras su acceso.', 'Entrega la contraseña temporal por un canal privado. Suspender o cambiar el rol cierra las sesiones.'],
  'gastos-admin': ['Ayuda de gastos', 'Registras, corriges o anulas los gastos de la operación.', 'El pago lo registra Finanzas. Un gasto pagado ya no se edita.'],
  eventos: ['Ayuda de eventos', 'Programas eventos y ceremonias por institución y sede.', 'Cancelar un evento detiene las ventas nuevas de sus ceremonias.'],
  paquetes: ['Ayuda de paquetes', 'Defines los paquetes, su precio, sus componentes, cuántas fotos traen y si se venden en el portal.', 'Cambiar un precio no modifica las ventas ya registradas.'],
  reportes: ['Ayuda de reportes', 'Consultas y descargas informes de la operación.', 'Cada archivo dice su período o corte y se genera con una consulta nueva.'],
  'resumen-financiero': ['Ayuda del resumen financiero', 'Reúne ventas, recaudos, cartera y gastos del período elegido.', 'Ventas y abonos van por fecha de registro; recaudos por confirmación y pagos por fecha efectiva.'],
  asignaciones: ['Ayuda de asignaciones', 'Asignas vendedores a inscripciones y ceremonias.', 'Reasignar no cambia el autor de las ventas anteriores.'],
  'graduandos-admin': ['Ayuda de graduandos', 'Consultas y corriges graduandos e inscripciones.', 'Revisa homónimos por ceremonia antes de unir o mover un registro.'],
  instituciones: ['Ayuda de instituciones', 'Creas colegios y universidades, agregas sedes e invitas a quien los representa.', 'Antes de crear una, búscala por nombre o NIT. Suspender un acceso se aplica de inmediato.'],
  solicitudes: ['Ayuda de solicitudes', 'Reúnes lo que piden las instituciones: cuentas nuevas, graduaciones y cambios.', 'Antes de dar acceso, comprueba a la persona por un teléfono público, no por el que vino en la solicitud.'],
  vinculacion: ['Ayuda de vinculación', 'Relacionas la cuenta de un graduando con su registro operativo.', 'Confirma la persona antes de vincular. Una vinculación errónea expone datos ajenos.'],
  'portal-graduando': ['Ayuda de Inicio', 'Aquí ves qué sigue: tu ceremonia, con fecha, hora y lugar, o cómo encontrarla si tu cuenta no está unida.', 'Si cambia la fecha, la hora o el lugar, sale un aviso con lo de antes y lo de ahora hasta que toques «Entendido».'],
  'compra-graduando': ['Ayuda de Mis paquetes', 'Aquí ves lo que tienes, compras otros paquetes de fotos y avisas tus pagos.', 'El primer pago va desde la mitad hasta el total. Después pagas el saldo completo. Avísanos con el comprobante: el saldo baja cuando Master Express encuentra el dinero.'],
  'fotos-graduando': ['Ayuda de Mis fotos', 'Aquí ves tus fotos de grado, las descargas y dices a dónde enviar las impresas.', 'Con saldo ves una muestra con marca de agua. Al completar el pago se abre la descarga y ya no se cierra.'],
  'ayuda-graduando': ['Ayuda para escribirnos', 'Elige qué necesitas y cuéntanos. Te respondemos aquí mismo.', 'Cada mensaje tiene un número. Si quieres agregar algo, escríbelo en el mismo mensaje.'],
  'fotos-admin': ['Ayuda de Fotos', 'Aquí subes las fotos de cada graduando y las publicas en su portal.', 'Subir no publica. Antes de publicar, mira que las fotos sean de esa persona y que estén las que compró.'],
  'envios-admin': ['Ayuda de Envíos', 'Son las fotos impresas de compras pagadas. El graduando escribe la dirección o dice que las recoge.', 'La dirección se puede corregir hasta que marques el envío como enviado. Antes de despachar, mírala otra vez aquí.'],
  'mensajes-admin': ['Ayuda de Mensajes', 'Es lo que escriben los graduandos desde Ayuda. Arriba sale quien lleva más tiempo esperando.', '«Responder» deja el mensaje abierto para seguir conversando. «Marcar como resuelto» lo cierra.'],
  'pagos-por-verificar': ['Ayuda de Pagos por verificar', 'Son los pagos que los graduandos avisaron desde su portal. Todavía no cuentan como dinero recibido.', 'Búscalo en el banco, escribe el valor que ves y mira si el vendedor ya lo había registrado.'],
  'pagos-avisados': ['Ayuda de Pagos avisados', 'Ves los pagos que avisaron los graduandos y sus comprobantes.', 'Solo consultas. Finanzas los busca en el banco y los confirma.'],
  'medios-de-pago': ['Ayuda de Medios de pago', 'Defines el QR, la cuenta, el enlace y el número de WhatsApp que ven los graduandos.', 'Compara el número y el titular con el banco antes de guardar. Cada cambio pide tu contraseña y queda en el historial.'],
  'graduandos-por-unir': ['Ayuda de Graduandos por unir', 'Cada tarjeta compara lo que escribió la persona con lo que dice el listado. Las que coinciden en documento y correo se unen solas.', 'Antes de tocar «Unir», mira el motivo de la diferencia: quien quede unido ve la ceremonia y la compra de esa persona.'],
  'portal-institucion': ['Ayuda de Inicio', 'Aquí ves tu próxima graduación y lo que falta por hacer. Toca una cifra para abrir su lista.', 'Empieza por «Por atender»: cada fila te lleva al lugar exacto.'],
  'graduaciones-institucion': ['Ayuda de graduaciones', 'Una graduación es el día. Cada acto de ese día es una ceremonia.', 'Las que están «En revisión» todavía no tienen fecha firme.'],
  'pedir-graduacion': ['Ayuda para pedir una graduación', 'Son cuatro pasos cortos. Si te falta un dato, guarda el borrador y sigue después.', 'Enviar no aparta la fecha: queda firme cuando Master Express la apruebe.'],
  'graduandos-institucion': ['Ayuda de graduandos', 'Aquí están las personas del listado de tus ceremonias.', '«Falta documento» no impide que la persona se gradúe, pero conviene completarlo.'],
  'subir-listado': ['Ayuda para subir el listado', 'Usa tu archivo como esté: la app busca los títulos y tú dices qué es cada columna. Por ejemplo: Valentina · Ruiz Díaz · TI · 1040123456 · 11 A.', 'Subir otro archivo no borra a nadie ni repite a quien ya está. Antes de guardar ves qué pasa con cada fila.'],
  'solicitudes-institucion': ['Ayuda de solicitudes', 'Aquí queda todo lo que pides y lo que responde Master Express.', 'Mira primero «Te toca responder»: Master Express espera un dato para seguir.'],
  'mi-institucion': ['Ayuda de Mi institución', 'Muestra los datos, las sedes y quién representa a tu institución.', 'El representante principal agrega sedes y propone a otras personas. El de apoyo ve solo sus sedes.'],
  'panel-taller': ['Ayuda de Hoy', 'Toca una cifra para ver solo esas tareas. Cada tarea tiene un botón que te lleva al lugar exacto.', 'Los graduandos no son prendas. Solo suman las prendas que ya se decidió que se necesitan.'],
  'produccion-taller': ['Ayuda de producción', 'Los filtros dicen cuántos trabajos trae cada uno. Las que se prestan o llegan hechas no se empiezan ni se terminan: salen de la bodega.', 'Una prenda terminada todavía no está entregada: eso se hace en su ceremonia.'],
  'avance-taller': ['Ayuda para anotar', 'Anota solo las que acabas de empezar o de terminar, no el total.', 'Sin conexión no se envía nada. Si se cortó mientras enviabas, comprueba el resultado antes de registrar otra vez.'],
  'prendas-taller': ['Ayuda de prendas', 'Aquí está la lista de prendas y materiales que se pueden pedir en una ceremonia.', '«Dejar de usar» no borra nada: lo anotado se conserva y la puedes volver a usar.'],
  'ceremonias-taller': ['Ayuda de ceremonias', 'Busca una graduación por institución, nombre, fecha o sede.', 'Una ceremonia cancelada sigue visible en su filtro.'],
  'graduandos-taller': ['Ayuda de la ceremonia', 'Mira qué prendas se necesitan, lo que se entrega o se recibe y los graduandos.', 'Si dos personas no se pueden distinguir, no elijas una al azar.'],
  'concesiones-taller': ['Ayuda de acceso de Taller', 'Concede o retira ceremonias a una cuenta Taller activa.', 'Autorizar una ceremonia no abre ventas, dinero ni otras ceremonias.'],
  'existencias-taller': ['Ayuda de existencias', 'Muestra cuántas hay para usar y cuántas están prestadas.', '«Para usar» son las que están buenas y no se han separado para una ceremonia.'],
  'historial-taller': ['Ayuda del historial', 'Aquí queda todo lo que entró, salió o volvió, con la hora y quién lo anotó.', 'Lo anotado no se borra. Si algo quedó mal, abre la prenda en Existencias y toca «No cuadran las cuentas».'],
  'prendas-ceremonia-taller': ['Ayuda para entregar y recibir', 'Toca «Entregar» o «Prestar», revisa la cantidad y confirma. Lo prestado se anota en «Recibir» cuando vuelve.', 'Una entrega o un préstamo no se borra: revisa la cantidad antes de confirmar.'],
  'ubicaciones-admin-taller': ['Ayuda de ubicaciones de Taller', 'Crea las ubicaciones del inventario y concede cada una a una cuenta Taller.', 'Inactivar una ubicación conserva su historial y no admite movimientos nuevos.'],
  'inventario-admin-taller': ['Ayuda de inventario de Taller', 'Ves las existencias y los movimientos de Taller.', 'Esta pantalla solo consulta. Los movimientos los registra Taller.'],
};

export function AyudaModulo({ id }) {
  const item = ayudas[id];
  if (!item) return null;
  const [nombre, para, comprobar] = item;
  return <AyudaContextual nombre={nombre}><p>{para}</p><p>{comprobar}</p></AyudaContextual>;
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
