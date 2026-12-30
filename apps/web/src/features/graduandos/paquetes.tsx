import { useState } from 'react';
import { Check, ShoppingBag } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { fechaLarga } from '@/features/institucion/fechas';
import { accesoPerdido, enviar, leer, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Aviso, Boton, Dialogo, EstadoConsulta, Opciones, Vacio } from '@/features/institucion/piezas';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { avisar } from '@/shared/utils/avisar';
import { guardado, paquetesPortal, yaLoTiene, type Compras, type PaqueteDelPortal } from './compras-contrato';
import { Escenario } from './escenario';
import { Incluye } from './mis-paquetes';
import { CLAVE_GRADUANDO, type Portal } from './portal-comun';

export function Paquetes({ portal, compras }: { portal: Portal; compras: Compras }) {
  const [elegido, elegir] = useState<PaqueteDelPortal | null>(null);
  const consulta = useQuery({
    queryKey: [CLAVE_GRADUANDO, portal.actorId, 'paquetes'], queryFn: ({ signal }) => leer('/api/mi-graduacion/paquetes', paquetesPortal, signal),
    retry: false, networkMode: 'always', refetchInterval: 20000, refetchOnWindowFocus: 'always',
  });
  const ceremonias = portal.inicio.ceremonias.filter(ceremonia => ceremonia.estado !== 'cancelada');
  const paquetes = accesoPerdido(consulta.error) ? undefined : consulta.data?.data;
  return <>
    {!compras.se_puede_pagar && <Aviso tono="info">Todavía no se puede pagar por aquí. <span className="font-normal">Puedes mirar los paquetes. Master Express abrirá la compra cuando tenga listos los datos para pagar.</span></Aviso>}
    <EstadoConsulta consulta={consulta} cargando="Buscando los paquetes…" />
    {paquetes?.length === 0 && <Vacio icono={ShoppingBag} titulo="Ahora no hay paquetes para comprar aquí">Cuando Master Express ofrezca uno, lo verás en esta pantalla.</Vacio>}
    {paquetes && paquetes.length > 0 && <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{paquetes.map(paquete => {
      const libres = ceremonias.filter(una => !yaLoTiene(compras, paquete.id, una.id));
      const suyo = ceremonias.map(una => yaLoTiene(compras, paquete.id, una.id)).find(uno => uno !== null);
      return <li key={paquete.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card transition-shadow duration-200 hover:shadow-md">
        <div className="relative aspect-video overflow-hidden bg-[#1f3350]"><Escenario /></div>
        <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
          <h2 className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">{paquete.nombre}</h2>
          <p className="font-heading text-3xl font-bold tabular-nums">{formatoCOP(paquete.precio)}</p>
          {paquete.descripcion && <p className="whitespace-pre-line text-base text-muted-foreground [overflow-wrap:anywhere]">{paquete.descripcion}</p>}
          <Incluye {...paquete} />
          {suyo && libres.length === 0 ? <div className="mt-auto grid gap-3">
            <EstadoOperativo tono="exito"><Check aria-hidden="true" />Ya lo tienes</EstadoOperativo>
            {suyo.clave && compras.se_puede_pagar
              ? <Boton ancho aria-label={'Pagar ' + paquete.nombre} onClick={() => portal.ir({ seccion: 'pagos', pagar: suyo.clave ?? undefined })}>Pagar</Boton>
              : <Boton ancho variante="outline" aria-label={'Ver mi ' + paquete.nombre} onClick={() => portal.ir({ seccion: 'adquiridos' })}>Ver en Mis paquetes</Boton>}
          </div>
            : libres.length > 0 && compras.se_puede_pagar && <Boton ancho className="mt-auto" aria-label={'Comprar ' + paquete.nombre} onClick={() => elegir(paquete)}>Comprar</Boton>}
        </div>
      </li>;
    })}</ul>}
    {elegido && <Comprar key={elegido.id} portal={portal} compras={compras} paquete={elegido} cerrar={() => elegir(null)} alCambiar={() => void consulta.refetch()} />}
  </>;
}

function Comprar({ portal, compras, paquete, cerrar, alCambiar }: { portal: Portal; compras: Compras; paquete: PaqueteDelPortal; cerrar: () => void; alCambiar: () => void }) {
  const ceremonias = portal.inicio.ceremonias.filter(ceremonia => ceremonia.estado !== 'cancelada' && !yaLoTiene(compras, paquete.id, ceremonia.id));
  const [ceremonia, elegir] = useState(ceremonias.length === 1 ? String(ceremonias[0].id) : '');
  const [falta, avisarFalta] = useState('');
  const envio = useEnvio<{ data: { id: number } }>(error => {
    if (error.estado !== 409) return false;
    alCambiar();
    portal.refrescar();
    if (error.codigo !== 'ya_lo_tienes') return false;
    avisar.info('Ya lo tienes', 'Desde aquí lo sigues y lo pagas.');
    portal.ir({ seccion: 'adquiridos' });
    return true;
  });
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado || envio.incierto} titulo={`¿Comprar ${paquete.nombre}?`} descripcion={`Vale ${formatoCOP(paquete.precio)}. Guardamos el precio cinco días mientras pagas.`}>
    <form className="grid gap-4" onSubmit={evento => {
      evento.preventDefault();
      if (!ceremonia) { avisarFalta('Elige para cuál ceremonia.'); return; }
      void envio.enviar({ registro_id: Number(ceremonia), paquete_id: paquete.id, revision: paquete.revision }, cuerpo => enviar('/api/mi-graduacion/pedidos', cuerpo, guardado), ({ data }) => {
        portal.refrescar();
        portal.ir({ seccion: 'pagos', pagar: 'P' + data.id });
      });
    }}>
      {ceremonias.length > 1 && <Opciones etiqueta="¿Para cuál ceremonia?" valor={ceremonia} error={falta} alElegir={valor => { elegir(valor); avisarFalta(''); }}
        opciones={ceremonias.map(una => ({ valor: String(una.id), etiqueta: una.institucion, detalle: `${una.nombre}, ${fechaLarga(una.fecha)}` }))} />}
      <AccionesEnvio envio={envio} accion="Comprar" ocupadoTexto="Haciendo el pedido…" cancelar={cerrar} />
    </form>
  </Dialogo>;
}
