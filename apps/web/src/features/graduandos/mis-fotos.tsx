import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Clock, Download, Images, Landmark, Lock, PackageOpen, Printer, Search, Truck } from 'lucide-react';
import { direccionDeArchivo } from '@/features/acceso/cliente-sesion';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { FotoPrivada, Visor } from '@/features/fotos/visor';
import { fechaLarga } from '@/features/institucion/fechas';
import { accesoPerdido, enviar, leer, mensajeInstitucion, useEnvio } from '@/features/institucion/peticiones-http';
import { Aviso, AyudaModulo, Boton, EstadoConsulta, Vacio } from '@/features/institucion/piezas';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { cn } from '@/shared/lib/utils';
import { avisar } from '@/shared/utils/avisar';
import { enCamino, porPagar } from './compras-contrato';
import { PedirEnvio } from './envio-fotos';
import { cuantasDigitales, cuantasImpresas, descargaDeTodas, direccionEscrita, enlaceDeFoto, misFotos, nombreDeCompra, type CompraConFotos, type FotoMia } from './fotos-contrato';
import { TituloCompra, useCompras } from './mis-paquetes';
import { CLAVE_GRADUANDO, type Portal } from './portal-comun';
import { recibido } from './portal-contrato';

export function useFotos(portal: Portal) {
  const consulta = useQuery({
    queryKey: [CLAVE_GRADUANDO, portal.actorId, 'fotos'], queryFn: ({ signal }) => leer('/api/mi-graduacion/fotos', misFotos, signal),
    enabled: portal.inicio.union === 'unida', retry: false, networkMode: 'always', refetchInterval: 30000, refetchOnWindowFocus: 'always',
  });
  return { consulta, fotos: accesoPerdido(consulta.error) ? undefined : consulta.data?.data };
}

/** Con el pago completo, la versión limpia. Con saldo, la muestra: el servidor no entrega otra. */
export const rutaDeFoto = (id: number, pagada: boolean) => `/api/mi-graduacion/fotos/${id}/${pagada ? 'liviana' : 'muestra'}`;

/** Baja el archivo sin salir de la página: el enlace llega con el nombre puesto. */
function bajar(url: string) {
  const enlace = document.createElement('a');
  enlace.href = direccionDeArchivo(url);
  enlace.rel = 'noopener';
  enlace.click();
}

export function MisFotos({ portal }: { portal: Portal }) {
  const { consulta, fotos } = useFotos(portal);
  const enviando = fotos?.compras.find(una => una.venta_id === portal.valor('envio') && una.envio && !['enviado', 'entregado'].includes(una.envio.estado));
  if (enviando) return <PedirEnvio key={enviando.venta_id} portal={portal} compra={enviando} />;
  const varias = new Set(fotos?.compras.map(una => una.ceremonia.id)).size > 1;
  return <>
    <EncabezadoOperativo nivel={1} titulo="Mis fotos" referencia={portal.titulo} ayuda={<AyudaModulo id="fotos-graduando" />} descripcion="Míralas, descárgalas y pide las impresas." />
    {portal.inicio.union !== 'unida' ? <section className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <p className="text-base">Primero une tu cuenta a tu graduación. Después verás tus fotos aquí.</p>
      <div className="acciones"><Boton icono={Search} onClick={() => portal.ir({ buscar: 1 })}>Buscar mi graduación</Boton></div>
    </section> : <>
      <EstadoConsulta consulta={consulta} cargando="Buscando tus fotos…" />
      {fotos && !fotos.disponible && <Vacio icono={Images} titulo="Tus fotos todavía no se pueden ver aquí">Master Express las mostrará cuando abra las ventas.</Vacio>}
      {fotos?.disponible && fotos.compras.length === 0 && <Vacio icono={Images} titulo="Todavía no tienes fotos">Cuando compres un paquete con fotos, las verás aquí.
        <Boton onClick={() => portal.ir({ seccion: 'paquetes' })}>Ver paquetes</Boton></Vacio>}
      {fotos?.compras.map(compra => <Compra key={compra.venta_id} portal={portal} compra={compra} varias={varias} />)}
    </>}
  </>;
}

function EstadoFotos({ compra }: { compra: CompraConFotos }) {
  switch (compra.estado) {
    case 'listas': return <EstadoOperativo tono="exito"><Check aria-hidden="true" />Listas</EstadoOperativo>;
    case 'esperando_pago': return <EstadoOperativo tono="aviso"><Lock aria-hidden="true" />Esperando pago</EstadoOperativo>;
    case 'en_preparacion': return <EstadoOperativo tono="info"><Clock aria-hidden="true" />En preparación</EstadoOperativo>;
  }
}

function Compra({ portal, compra, varias }: { portal: Portal; compra: CompraConFotos; varias: boolean }) {
  const cancelada = compra.ceremonia.estado === 'cancelada';
  return <article aria-label={`Fotos de ${nombreDeCompra(compra)}`} className="grid gap-5 rounded-xl border border-border bg-card p-4 sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <TituloCompra nombre={nombreDeCompra(compra)} fecha={compra.ceremonia.fecha} ceremonia={varias ? compra.ceremonia : undefined} />
      {!(cancelada && compra.fotos.length === 0) && (compra.digitales > 0 || compra.fotos.length > 0) && <EstadoFotos compra={compra} />}
    </header>
    {cancelada && compra.fotos.length === 0 ? <p className="text-base">Tu ceremonia fue cancelada. Lo que compraste sigue guardado. Master Express te dirá qué sigue.</p> : <>
      {compra.fotos.length > 0 ? <Digitales portal={portal} compra={compra} />
        : compra.digitales > 0 && <p className="text-base">{cuantasDigitales(compra.digitales)}. {['por_venir', 'hoy'].includes(compra.ceremonia.estado) ? 'Las preparamos después de tu ceremonia y te avisamos cuando estén.' : 'Las estamos preparando. Te avisamos cuando estén listas.'}</p>}
      {compra.impresas > 0 && !cancelada && <Impresas portal={portal} compra={compra} />}
    </>}
  </article>;
}

function Digitales({ portal, compra }: { portal: Portal; compra: CompraConFotos }) {
  const [abierta, abrir] = useState<number | null>(null);
  // Las nuevas se marcan como vistas al mostrarlas, pero la señal se queda mientras la persona esté en esta pantalla.
  const [nuevas, recordar] = useState<ReadonlySet<number>>(new Set());
  const anotadas = useRef(new Set<number>());
  const porAnotar = compra.fotos.filter(foto => foto.nueva && !anotadas.current.has(foto.id)).map(foto => foto.id).join(',');
  useEffect(() => {
    if (!porAnotar) return;
    const ids = porAnotar.split(',').map(Number);
    ids.forEach(id => anotadas.current.add(id));
    recordar(antes => new Set([...antes, ...ids]));
    enviar('/api/mi-graduacion/fotos/vistas', { fotos: ids }, recibido).catch(() => ids.forEach(id => anotadas.current.delete(id)));
  }, [porAnotar]);

  const envio = useEnvio<{ data: { url: string } }>(error => { avisar.peligro('No se pudo descargar la foto.', mensajeInstitucion(error)); return true; });
  const guardar = (foto: FotoMia) => envio.enviarSinClave(() => leer(`/api/mi-graduacion/fotos/${foto.id}/descarga`, enlaceDeFoto, AbortSignal.timeout(15000)), ({ data }) => {
    bajar(data.url);
    avisar.exito('Descargando tu foto.', 'Es la original, sin marca de agua. Búscala en tus descargas.');
  });
  return <div className="grid gap-4">
    {compra.pagada ? <DescargarTodas compra={compra} /> : <FaltaPagar portal={portal} compra={compra} />}
    <ul className="album">{compra.fotos.map((foto, indice) => <li key={foto.id}>
      <button type="button" onClick={() => abrir(indice)} aria-label={`Abrir la foto ${indice + 1}${nuevas.has(foto.id) ? ', nueva' : ''}`} className="album__foto">
        <FotoPrivada ruta={rutaDeFoto(foto.id, compra.pagada)} alt="" className="size-full object-cover" />
        {nuevas.has(foto.id) && <span className="album__marca">Nueva</span>}
      </button>
    </li>)}</ul>
    <Visor fotos={compra.fotos} abierta={abierta} cerrar={() => abrir(null)} ruta={foto => rutaDeFoto(foto.id, compra.pagada)} nombre="Tu graduación" acciones={foto => <>
      {compra.pagada ? <Boton key="guardar" icono={Download} disabled={envio.ocupado} onClick={() => guardar(foto)}><span className="lg:hidden">Guardar en mi celular</span><span className="hidden lg:inline">Guardar esta foto</span></Boton>
        : compra.ceremonia.estado !== 'cancelada' && <Boton key="pagar" icono={Landmark} onClick={() => portal.ir({ seccion: 'pagos' })}>Completar el pago</Boton>}
      <Boton key="ajena" variante="outline" className="text-foreground" onClick={() => portal.ir({ seccion: 'ayuda', nuevo: 'fotos', foto: foto.id })}>Esta foto no es mía</Boton>
    </>} />
  </div>;
}

function FaltaPagar({ portal, compra }: { portal: Portal; compra: CompraConFotos }) {
  const { compras } = useCompras(portal);
  const venta = compras?.ventas.find(una => una.id === compra.venta_id);
  if (compra.ceremonia.estado === 'cancelada') return <Aviso tono="info">Por ahora ves una muestra de cada foto. <span className="font-normal">Master Express te dirá qué sigue.</span></Aviso>;
  const verificando = Boolean(venta && enCamino(venta.reportes).length > 0) || venta?.maximo === '0';
  const sePaga = compras?.se_puede_pagar && porPagar(compras).some(uno => uno.clave === compra.venta_id);
  return <Aviso tono="aviso"><div className="grid gap-3">
    <p>{verificando ? 'Estamos verificando tu pago' : `Te faltan ${formatoCOP(compra.saldo)} para descargarlas`}
      <span className="block font-normal text-foreground">{verificando ? 'Cuando lo confirmemos se abre la descarga. Mientras tanto ves una muestra de cada foto.' : 'Mientras tanto ves una muestra de cada foto. Al completar el pago se abre la descarga.'}</span></p>
    {sePaga ? <div className="acciones"><Boton icono={Landmark} onClick={() => portal.ir({ seccion: 'pagos', pagar: compra.venta_id })}>Pagar {formatoCOP(compra.saldo)}</Boton></div>
      : <div className="acciones"><Boton variante="outline" className="text-foreground" onClick={() => portal.ir({ seccion: 'pagos' })}>Ver mis pagos</Boton></div>}
  </div></Aviso>;
}

/** El archivo se arma en el servidor. Se pregunta hasta que esté y se descarga solo. */
function DescargarTodas({ compra }: { compra: CompraConFotos }) {
  const [preparando, preparar] = useState(false);
  const vigente = useRef(true);
  useEffect(() => { vigente.current = true; return () => { vigente.current = false; }; }, []);
  async function pedir() {
    preparar(true);
    try {
      for (let vez = 0; vez < 200 && vigente.current; vez++) {
        const { data } = await enviar(`/api/mi-graduacion/compras/${compra.venta_id}/descarga`, {}, descargaDeTodas);
        if (!vigente.current) return;
        if (data.estado === 'lista' && data.url) {
          bajar(data.url);
          avisar.exito('Descargando tus fotos.', 'Vienen todas en un archivo comprimido. Ábrelo para verlas.');
          return;
        }
        await new Promise(seguir => setTimeout(seguir, 3000));
      }
      if (vigente.current) avisar.info('Tus fotos se siguen preparando.', 'Vuelve en unos minutos y toca «Descargar todas» otra vez.');
    } catch (error) {
      if (vigente.current) avisar.peligro('No se pudieron descargar.', mensajeInstitucion(error));
    } finally {
      if (vigente.current) preparar(false);
    }
  }
  if (compra.fotos.length < 2) return null;
  return <div className="grid gap-2">
    <div className="acciones"><Boton icono={Download} disabled={preparando} onClick={() => void pedir()}>{preparando ? 'Preparando el archivo…' : `Descargar todas (${compra.fotos.length})`}</Boton></div>
    <p role="status" className="text-base text-muted-foreground">{preparando ? 'Puede tardar unos minutos. Se descarga solo cuando esté; no cierres esta pantalla.' : 'Bajan en un solo archivo. En el celular es más fácil abrir cada foto y guardarla.'}</p>
  </div>;
}

const PASOS = { preparando: 0, devuelto: 0, enviado: 1, entregado: 2, sin_datos: -1 } as const;

function Impresas({ portal, compra }: { portal: Portal; compra: CompraConFotos }) {
  const { envio } = compra;
  const pedir = () => portal.ir({ seccion: 'fotos', envio: compra.venta_id });
  const recoge = envio?.modo === 'recoge';
  const pasos = envio && envio.estado !== 'sin_datos' ? recoge
    ? [['Preparando', 'Las recoges tú.', 0], ['Entregado', envio.entregado_a ? `Las recibió ${envio.entregado_a}.` : '', 2]] as const
    : [['Preparando', direccionEscrita(envio), 0], ['Enviado', envio.guia ? `${envio.transportadora}, guía ${envio.guia}` : '', 1], ['Entregado', envio.entregado_a ? `Las recibió ${envio.entregado_a}.` : '', 2]] as const : [];
  const hecho = envio ? PASOS[envio.estado] : -1;
  return <section aria-label="Fotos impresas" className="grid gap-4 border-t border-border pt-5">
    <h3 className="flex items-center gap-2 font-heading text-lg font-semibold"><Printer aria-hidden="true" className="size-5 shrink-0 text-[hsl(var(--interactivo))]" />{cuantasImpresas(compra.impresas)}</h3>
    {!compra.pagada || !envio ? <p className="text-base">Al completar el pago te preguntamos a dónde enviarlas.</p>
      : envio.estado === 'sin_datos' ? <>
        <p className="text-base">Dinos si te las enviamos o si las recoges.</p>
        <div className="acciones"><Boton icono={Truck} onClick={pedir}>Elegir cómo recibirlas</Boton></div>
      </> : <>
        {envio.estado === 'devuelto' && <Aviso tono="aviso">El envío se devolvió. <span className="font-normal text-foreground">{envio.motivo?.trim().replace(/([^.!?])$/, '$1.')} Corrige la dirección y lo enviamos otra vez.</span></Aviso>}
        <ol className="grid gap-3">{pasos.map(([nombre, detalle, lugar]) => <li key={nombre} aria-current={hecho === lugar ? 'step' : undefined} className={cn('flex gap-3 text-base', hecho < lugar && 'text-muted-foreground')}>
          <span aria-hidden="true" className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2', hecho >= lugar ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>{hecho >= lugar && <Check className="size-4" />}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]"><strong>{nombre}</strong>{hecho < lugar && <span className="sr-only">, todavía no</span>}{hecho >= lugar && detalle && <span className="block text-muted-foreground">{detalle}</span>}</span>
        </li>)}</ol>
        {recoge && envio.estado === 'preparando' && <p className="text-base text-muted-foreground">Si no sabes cuándo o dónde recogerlas, pregúntanos en Ayuda.</p>}
        {['preparando', 'devuelto'].includes(envio.estado) && <div className="acciones"><Boton key={envio.estado} variante={envio.estado === 'devuelto' ? 'default' : 'outline'} icono={PackageOpen} onClick={pedir}>{envio.estado === 'devuelto' ? 'Corregir la dirección' : 'Cambiar cómo las recibo'}</Boton></div>}
      </>}
    {compra.ceremonia.estado === 'por_venir' && envio?.estado === 'sin_datos' && <p className="text-base text-muted-foreground">Se imprimen después de tu ceremonia, el {fechaLarga(compra.ceremonia.fecha)}.</p>}
  </section>;
}
