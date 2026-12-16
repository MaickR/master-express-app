import { useRef, useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

const guias = {
  finanzas: {
    titulo: 'Finanzas',
    proposito: 'Compruebas el dinero recibido, registras el pago de gastos ya creados y consultas la caja y la cartera.',
    modulos: ['Recaudos por verificar y su historial', 'Ventas y cartera', 'Gastos pendientes de pago', 'Conciliación y sus archivos'],
  },
  vendedor: {
    titulo: 'Vendedor',
    proposito: 'Registras ventas y abonos de los graduandos que tienes asignados, también si se interrumpe la conexión.',
    modulos: ['Ceremonias y graduandos de tu ámbito', 'Ventas de uno o varios paquetes', 'Abonos y operaciones pendientes'],
  },
  administrador: {
    titulo: 'Administración',
    proposito: 'Administras cuentas, programación, catálogo y gastos. No confirmas recaudos ni registras el pago de un gasto.',
    modulos: ['Cuentas y roles', 'Instituciones, eventos y ceremonias', 'Graduandos y paquetes', 'Gastos e informes'],
  },
  colaborador: {
    titulo: 'Colaborador',
    proposito: 'Consultas el panel que tu cuenta tiene habilitado. No administra dinero ni cuentas.',
    modulos: ['Panel del colaborador'],
  },
  graduando: {
    titulo: 'Graduando',
    proposito: 'Consultas tu información y el estado de tu vínculo con la institución.',
    modulos: ['Tu portal de graduando'],
  },
  institucion: {
    titulo: 'Institución',
    proposito: 'Consultas la programación y los eventos de tu institución.',
    modulos: ['Tu portal institucional'],
  },
};

export const rolesConGuia = Object.keys(guias);

export function BienvenidaRol({ codigo, identidad, voluntaria = false, alCerrar, restaurar }) {
  const conocida = identidad?.guias_vistas?.includes(codigo);
  const [abierta, setAbierta] = useState(voluntaria || (!identidad?.cambio_clave_pendiente && !conocida));
  const cerrado = useRef(false);
  const guia = guias[codigo];
  if (!guia || !abierta) return null;
  async function cerrar() {
    if (cerrado.current) return;
    cerrado.current = true;
    setAbierta(false);
    if (!conocida && codigo) {
      try {
        await solicitar('/sanctum/csrf-cookie', AbortSignal.timeout(8000));
        await solicitar('/api/mi-perfil/guia', AbortSignal.timeout(8000), { rol: codigo });
        if (Array.isArray(identidad.guias_vistas) && !identidad.guias_vistas.includes(codigo)) identidad.guias_vistas.push(codigo);
      } catch { /* La guía puede volver a ofrecerse si el registro no se guardó. */ }
    }
    alCerrar?.();
    const destino = restaurar;
    queueMicrotask(() => (document.getElementById(destino) ?? document.querySelector('[data-titulo-operativo]'))?.focus());
  }
  const nombre = identidad?.nombre?.trim();
  return <Dialog open={abierta} onOpenChange={valor => { if (!valor) void cerrar(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-auto">
      <DialogHeader>
        <DialogTitle>{nombre ? `Hola, ${nombre}` : 'Hola'}</DialogTitle>
        <DialogDescription>{guia.proposito}</DialogDescription>
      </DialogHeader>
      <ul className="list-disc space-y-1 pl-5 text-sm">{guia.modulos.map(item => <li key={item}>{item}</li>)}</ul>
      <Button className="min-h-11" onClick={() => void cerrar()}>Comenzar</Button>
    </DialogContent>
  </Dialog>;
}

const ayudas = {
  'panel-finanzas': ['Ayuda del panel principal', 'Muestra lo que debes atender y el movimiento de hoy en tu ámbito.', 'Comprueba la hora de la consulta antes de usar una cifra.'],
  recaudos: ['Ayuda de recaudos', 'Reúnes los recibos por verificar, los confirmados y el historial.', 'Coteja serie, referencia, valor y medio antes de confirmar.'],
  'ventas-finanzas': ['Ayuda de ventas y cartera', 'Consultas cada venta con su vendedor, lo vendido y lo que falta por cobrar.', 'El saldo descuenta solo el recaudo ya confirmado.'],
  'gastos-finanzas': ['Ayuda de gastos', 'Registras el pago de gastos creados por otra cuenta.', 'No pagues un gasto propio ni uno cuyo valor cambió.'],
  'pago-gasto': ['Ayuda del registro de pago', 'Dejas constancia del desembolso ya realizado.', 'La fecha efectiva puede ser distinta del momento en que guardas la constancia.'],
  conciliacion: ['Ayuda de conciliación', 'Comparas ventas, recaudos y gastos de un período con la cartera al corte.', 'El resultado de caja no es utilidad, saldo bancario ni efectivo físico.'],
  'informe-ventas': ['Ayuda del informe de ventas', 'Descargas las ventas del período, hasta mil por archivo.', 'El archivo usa las fechas de venta. Los demás filtros de la lista no viajan al archivo.'],
  caja: ['Ayuda del resultado de caja', 'Resta los gastos pagados en el período al recaudo confirmado del mismo período.', 'Un valor negativo significa que los pagos superaron ese recaudo.'],
  'corte-ventas': ['Ayuda de ventas y recaudos', 'Separa lo vendido, lo abonado y lo que sigue sin confirmar al corte.', 'Un abono registrado todavía no es recaudo confirmado.'],
  'corte-cartera': ['Ayuda de la cartera', 'Suma el saldo de todas las ventas hasta el corte, incluidas las anteriores al período.', 'No es el recaudo del día ni el efectivo en caja.'],
  'corte-gastos': ['Ayuda del control de gastos', 'Agrupa vigentes, anulados y pendientes según la fecha del gasto y el corte.', 'Los pagados del período ya aparecen en los indicadores principales.'],
  'panel-vendedor': ['Ayuda del panel de vendedor', 'Reúnes ceremonias, graduandos y el estado de tus ventas.', 'Prepara la venta con la inscripción y los paquetes que te corresponden.'],
  ceremonias: ['Ayuda de ceremonias', 'Consultas la programación vigente y el historial de tu ámbito.', 'Una ceremonia cancelada no admite una venta nueva.'],
  'graduandos-vendedor': ['Ayuda de graduandos', 'Ves las inscripciones que puedes atender.', 'Confirma la persona y la ceremonia antes de vender.'],
  catalogo: ['Ayuda del catálogo', 'Consultas los paquetes y precios que puedes ofrecer.', 'El precio de una venta ya hecha no cambia si luego cambia el catálogo.'],
  'ventas-vendedor': ['Ayuda de ventas', 'Registras ventas y abonos, y consultas su saldo.', 'El máximo de otro abono solo limita lo que aún puedes registrar.'],
  'panel-admin': ['Ayuda del panel de administración', 'Ves el estado de la operación y abres los pendientes de tu rol.', 'Administración no confirma recaudos ni registra el pago de un gasto.'],
  'portal-graduando': ['Ayuda del portal', 'Consultas tu cuenta y el estado de tu vinculación.', 'La ceremonia se confirma desde MasterExpress.'],
  'portal-institucion': ['Ayuda del portal institucional', 'Consultas las instituciones y la programación que representas.', 'Esta vista no administra dinero ni cuentas internas.'],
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
      <button type="button" aria-label={nombre} className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
        <CircleHelp aria-hidden className="size-5" />
      </button>
    </PopoverTrigger>
    <PopoverContent align="end" className="space-y-2 text-sm">{children}</PopoverContent>
  </Popover>;
}
