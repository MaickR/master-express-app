import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Clock, Copy, Download, Landmark } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { hoyEnColombia } from '@/features/institucion/fechas';
import { accesoPerdido, enviar, leer, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Aviso, Boton, Campo, CampoFecha, CampoLista, CampoValor, EstadoConsulta, Opciones, Vacio } from '@/features/institucion/piezas';
import { Pasos } from '@/features/institucion/portal-comun';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { cn } from '@/shared/lib/utils';
import { buttonVariants } from '@/shared/ui/button';
import { avisar } from '@/shared/utils/avisar';
import { destinos, guardado, MEDIOS, mediosPortal, mitad, type Compras, type Medio, type Reporte } from './compras-contrato';
import { CampoImagen, useImagenPrivada, type ImagenElegida } from './imagenes';
import { CLAVE_GRADUANDO, Volver, type Portal } from './portal-comun';

const marco = 'grid gap-5 rounded-xl border border-border bg-card p-4 sm:p-6';
const valido = (valor: string) => /^[1-9]\d{0,9}$/.test(valor);
const aMiCompra = (portal: Portal) => portal.ir({ seccion: 'compra' });
const useMedios = (portal: Portal) => useQuery({
  queryKey: [CLAVE_GRADUANDO, portal.actorId, 'medios'], queryFn: ({ signal }) => leer('/api/mi-graduacion/medios-de-pago', mediosPortal, signal),
  retry: false, networkMode: 'always', refetchOnWindowFocus: 'always',
});

/** Tres pasos. El paso y el valor van en la dirección: al volver de la app del banco siguen ahí. */
export function Pagar({ portal, compras }: { portal: Portal; compras: Compras }) {
  const destino = destinos(compras).find(uno => uno.clave === portal.valor('pagar'));
  const paso = Math.min(3, Math.max(1, Number(portal.valor('paso')) || 1));
  const titulo = useRef<HTMLHeadingElement>(null);
  const anterior = useRef(paso);
  useEffect(() => { if (anterior.current !== paso) { anterior.current = paso; titulo.current?.focus(); window.scrollTo(0, 0); } }, [paso]);
  if (!destino || !compras.se_puede_pagar) return <>
    <Volver alVolver={() => aMiCompra(portal)}>Mi compra</Volver>
    <EncabezadoOperativo nivel={1} titulo="Pagar" referencia={portal.titulo} descripcion="Tu compra y tus pagos están en Mi compra." />
    <Vacio icono={Landmark} titulo={compras.se_puede_pagar ? 'Aquí no hay nada por pagar' : 'Todavía no se puede pagar por aquí'}>
      {compras.se_puede_pagar ? 'Puede que ya esté pagado o que el pedido se haya cerrado.' : 'Master Express está preparando los datos para pagar.'}
      <Boton onClick={() => aMiCompra(portal)}>Ver mi compra</Boton>
    </Vacio>
  </>;
  const escrito = portal.valor('valor');
  const valor = valido(escrito) ? escrito : destino.saldo;
  const ir = (a: number, nuevo = valor) => portal.ir({ seccion: 'compra', pagar: destino.clave, paso: a > 1 ? a : undefined, valor: nuevo === destino.saldo ? undefined : nuevo });
  return <>
    <Volver alVolver={() => aMiCompra(portal)}>Mi compra</Volver>
    <EncabezadoOperativo nivel={1} titulo={'Pagar ' + destino.nombre} referencia={portal.titulo} descripcion={(destino.esPedido ? 'Pedido ' : 'Compra ') + destino.folio} />
    <Pasos nombres={['Valor', 'Pagar', 'Avisar']} actual={paso - 1} />
    {paso === 1 ? <Cuanto saldo={destino.saldo} completo={destino.esPedido} inicial={valor} titulo={titulo} seguir={nuevo => ir(2, nuevo)} />
      : paso === 2 ? <Datos portal={portal} valor={valor} folio={destino.folio} titulo={titulo} atras={() => ir(1)} seguir={() => ir(3)} />
        : <section className={marco}>
          <h2 ref={titulo} tabIndex={-1} className="font-heading text-xl font-semibold outline-none">Cuéntanos del pago</h2>
          <Formulario portal={portal} valor={valor} ruta="/api/mi-graduacion/reportes" destino={destino.cuerpo} atras={() => ir(2)} />
        </section>}
  </>;
}

type Titulo = { titulo: React.RefObject<HTMLHeadingElement> };

function Cuanto({ saldo, completo, inicial, titulo, seguir }: Titulo & { saldo: string; completo: boolean; inicial: string; seguir: (valor: string) => void }) {
  const media = completo ? null : mitad(saldo);
  const conocido = inicial === saldo || inicial === media;
  const [elegido, elegir] = useState(inicial);
  const [otro, escribir] = useState(conocido ? '' : inicial);
  const [error, avisarError] = useState('');
  const opciones = [{ valor: saldo, etiqueta: 'Todo: ' + formatoCOP(saldo), detalle: 'Completas el pago' }, ...(media ? [{ valor: media, etiqueta: 'La mitad: ' + formatoCOP(media), detalle: 'Queda saldo pendiente' }] : [])];
  return <form noValidate className={marco} onSubmit={evento => {
    evento.preventDefault();
    const valor = otro || elegido;
    if (!valido(valor) || (BigInt(valor) < 1000n && valor !== saldo)) avisarError('Escribe un valor desde $1.000.');
    else if (BigInt(valor) > BigInt(saldo)) avisarError(`Solo debes ${formatoCOP(saldo)}.`);
    else seguir(valor);
  }}>
    <h2 ref={titulo} tabIndex={-1} className="font-heading text-xl font-semibold outline-none">¿Cuánto vas a pagar?</h2>
    <Opciones etiqueta="Elige un valor" valor={otro ? '' : elegido} opciones={opciones} alElegir={valor => { elegir(valor); escribir(''); avisarError(''); }} />
    {!completo && <CampoValor etiqueta="Otro valor" valor={otro} error={error} alCambiar={valor => { escribir(valor); avisarError(''); }} />}
    <div className="acciones"><Boton type="submit">Continuar</Boton></div>
  </form>;
}

function Copiar({ etiqueta, valor, copia }: { etiqueta: string; valor: string; copia: string }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3 first:border-t-0">
    <div className="min-w-0"><p className="text-base text-muted-foreground">{etiqueta}</p><p className="text-lg font-semibold tabular-nums [overflow-wrap:anywhere]">{valor}</p></div>
    <button type="button" aria-label={'Copiar ' + etiqueta.toLocaleLowerCase('es-CO')} className={cn(buttonVariants({ variant: 'outline' }), 'min-h-12 text-base')}
      onClick={() => { void Promise.resolve().then(() => navigator.clipboard.writeText(copia)).then(() => avisar.exito('Copiado', 'Pégalo en la app de tu banco.'), () => avisar.info('No se pudo copiar', 'Cópialo a mano: ' + copia)); }}>
      <Copy aria-hidden="true" className="size-5" />Copiar
    </button>
  </div>;
}

function Qr({ portal, medio, titular }: { portal: Portal; medio: number; titular: string }) {
  const imagen = useImagenPrivada('/api/mi-graduacion/medios-de-pago/qr', [portal.actorId, medio]);
  return <div className="grid content-start justify-items-center gap-3">
    {imagen.direccion ? <img src={imagen.direccion} alt={'Código QR para pagarle a ' + titular} className="w-full max-w-64 rounded-xl border border-border bg-white p-2" />
      : <p role="status" className="grid aspect-square w-full max-w-64 place-items-center rounded-xl bg-muted p-4 text-center text-base text-muted-foreground">{imagen.isError ? 'No pudimos mostrar el QR. Usa el número de cuenta.' : 'Abriendo el QR…'}</p>}
    {imagen.isError && <Boton variante="outline" onClick={() => void imagen.refetch()}>Volver a intentar</Boton>}
    {imagen.direccion && <a href={imagen.direccion} download={'qr-master-express.' + (imagen.data?.type === 'image/png' ? 'png' : 'jpg')} className={cn(buttonVariants({ variant: 'outline' }), 'min-h-12 w-full max-w-64 text-base')}
      onClick={() => avisar.info('El QR se guarda en tu equipo', 'Ábrelo desde la app de tu banco.')}><Download aria-hidden="true" className="size-5" />Guardar el QR</a>}
  </div>;
}

function Datos({ portal, valor, folio, titulo, atras, seguir }: Titulo & { portal: Portal; valor: string; folio: string; atras: () => void; seguir: () => void }) {
  const consulta = useMedios(portal);
  const medios = accesoPerdido(consulta.error) ? undefined : consulta.data?.data;
  const cuenta = medios?.cuenta;
  return <section className={marco}>
    <h2 ref={titulo} tabIndex={-1} className="font-heading text-xl font-semibold outline-none">Paga desde tu banco</h2>
    <EstadoConsulta consulta={consulta} cargando="Buscando los datos para pagar…" />
    {medios && <>
      <div className={cn('grid gap-6', cuenta?.qr && 'md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]')}>
        {cuenta?.qr && <Qr portal={portal} medio={cuenta.qr} titular={cuenta.titular} />}
        <div className="grid content-start gap-3">
          <div><p className="text-base text-muted-foreground">Valor exacto</p><p className="font-heading text-4xl font-bold tabular-nums">{formatoCOP(valor)}</p></div>
          <div>
            {cuenta && <Copiar etiqueta={`Cuenta ${cuenta.tipo_cuenta === 'ahorros' ? 'de ahorros' : 'corriente'}, ${cuenta.banco}`} valor={cuenta.numero} copia={cuenta.numero} />}
            <Copiar etiqueta="Valor" valor={formatoCOP(valor)} copia={valor} />
            <Copiar etiqueta="Escribe en la descripción" valor={folio} copia={folio} />
          </div>
          {cuenta && <p className="text-base">A nombre de <strong>{cuenta.titular}</strong>. Si tu banco muestra otro nombre, no pagues y avísale a Master Express.</p>}
          {medios.enlace && <div className="grid gap-2 border-t border-border pt-4">
            <p className="text-base">{cuenta ? '¿Prefieres pagar con tarjeta?' : 'Paga con el enlace.'} Se abre en otra página. Escribe allá el valor.</p>
            <a href={medios.enlace} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: 'outline' }), 'min-h-12 w-full text-base sm:w-fit')}><ArrowUpRight aria-hidden="true" className="size-5" />Abrir el enlace de pago</a>
          </div>}
        </div>
      </div>
      {cuenta?.qr && <Aviso tono="info">Escribe tú el valor. <span className="font-normal">El QR no lo trae. Al terminar, guarda el comprobante y vuelve aquí.</span></Aviso>}
    </>}
    <div className="acciones"><Boton variante="outline" onClick={atras}>Atrás</Boton><Boton icono={Check} disabled={!medios} onClick={seguir}>Ya pagué</Boton></div>
  </section>;
}

const campos = ['valor', 'medio', 'comprobante', 'quien_pago', 'fecha_pago', 'imagen'] as const;
type Errores = Partial<Record<typeof campos[number], string>>;

/** Los datos del pago. Sirve para avisar y para corregir lo que pidió Finanzas. */
function Formulario({ portal, valor: inicial, ruta, destino, atras, anterior }: { portal: Portal; valor: string; ruta: string; destino: object; atras: () => void; anterior?: Reporte }) {
  const medios = useMedios(portal).data?.data;
  const [valor, cambiarValor] = useState(inicial);
  const [medio, cambiarMedio] = useState<Medio | ''>(anterior?.medio ?? '');
  const [comprobante, cambiarComprobante] = useState(anterior?.comprobante ?? '');
  const [quien, cambiarQuien] = useState(anterior?.quien_pago ?? '');
  const [fecha, cambiarFecha] = useState(anterior?.fecha_pago ?? hoyEnColombia());
  const [imagen, cambiarImagen] = useState<ImagenElegida | null>(null);
  const [propios, marcar] = useState<Errores>({});
  const formulario = useRef<HTMLFormElement>(null);
  const envio = useEnvio<{ data: { id: number } }>();
  const errores: Errores = { ...envio.errores, ...propios };
  const quieto = envio.ocupado || envio.incierto;
  const limpiar = (campo: keyof Errores) => { marcar(actual => ({ ...actual, [campo]: undefined })); envio.quitarError(campo); };
  useEffect(() => { formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [envio.errores, propios]);
  const opciones = (Object.keys(MEDIOS) as Medio[]).filter(uno => uno === anterior?.medio || !medios || (uno === 'enlace' ? medios.enlace : uno === 'qr' ? medios.cuenta?.qr : medios.cuenta));
  return <form ref={formulario} noValidate className="grid gap-5" onSubmit={evento => {
    evento.preventDefault();
    const faltan: Errores = {
      ...(valido(valor) ? {} : { valor: 'Escribe el valor que pagaste.' }),
      ...(comprobante.replace(/[\s-]/g, '').length >= 4 ? {} : { comprobante: 'Escribe el número del comprobante, mínimo cuatro letras o números.' }),
      ...(medio ? {} : { medio: 'Elige cómo pagaste.' }),
      ...(quien.trim() ? {} : { quien_pago: 'Escribe el nombre de quien pagó.' }),
      ...(fecha ? {} : { fecha_pago: 'Elige el día en que pagaste.' }),
    };
    marcar(faltan);
    if (Object.keys(faltan).length > 0) return;
    void envio.enviar({ ...destino, valor, medio, comprobante: comprobante.trim(), quien_pago: quien.trim(), fecha_pago: fecha, ...(imagen ? { imagen: imagen.base64 } : {}) },
      cuerpo => enviar(ruta, cuerpo, guardado, campos, imagen ? 90000 : undefined), ({ data }) => { portal.refrescar(); portal.ir({ seccion: 'compra', enviado: data.id }); });
  }}>
    <fieldset disabled={quieto} className="grid min-w-0 gap-5">
      <div className="grid gap-5 md:grid-cols-2">
        <CampoValor etiqueta="Valor que pagaste" valor={valor} error={errores.valor} disabled={quieto} alCambiar={nuevo => { cambiarValor(nuevo); limpiar('valor'); }} />
        <Campo etiqueta="Número del comprobante" indicacion="Escribe el número que da el banco" value={comprobante} maxLength={40} error={errores.comprobante} onChange={evento => { cambiarComprobante(evento.target.value); limpiar('comprobante'); }} />
        <CampoLista etiqueta="¿Cómo pagaste?" value={medio} error={errores.medio} onChange={evento => { cambiarMedio(evento.target.value as Medio | ''); limpiar('medio'); }}>
          <option value="">Elige una opción</option>{opciones.map(uno => <option key={uno} value={uno}>{MEDIOS[uno]}</option>)}
        </CampoLista>
        <CampoFecha etiqueta="¿Qué día pagaste?" valor={fecha} max={hoyEnColombia()} error={errores.fecha_pago} disabled={quieto} alCambiar={nuevo => { cambiarFecha(nuevo); limpiar('fecha_pago'); }} />
        <Campo className="md:col-span-2" etiqueta="¿A nombre de quién salió el dinero?" indicacion="Escribe el nombre de quien pagó" autoComplete="name" value={quien} maxLength={150} error={errores.quien_pago} onChange={evento => { cambiarQuien(evento.target.value); limpiar('quien_pago'); }} />
      </div>
      <CampoImagen etiqueta={anterior?.con_foto ? 'Cambiar la foto del comprobante' : 'Agregar foto del comprobante'} detalle={anterior?.con_foto ? 'Ya tenemos la que enviaste' : 'Ayuda a encontrarlo más rápido. JPG o PNG, hasta 5 MB'}
        elegida={imagen} error={errores.imagen} disabled={quieto} alCambiar={nueva => { cambiarImagen(nueva); limpiar('imagen'); }} />
    </fieldset>
    <AccionesEnvio envio={envio} accion="Enviar para verificar" ocupadoTexto="Enviando…" cancelar={atras} textoCancelar={anterior ? 'Cancelar' : 'Atrás'} />
  </form>;
}

export function Corregir({ portal, compras }: { portal: Portal; compras: Compras }) {
  const reporte = [...compras.ventas, ...compras.pedidos].flatMap(uno => uno.reportes).find(uno => String(uno.id) === portal.valor('corregir') && uno.estado === 'falta_dato');
  return <>
    <Volver alVolver={() => aMiCompra(portal)}>Mi compra</Volver>
    <EncabezadoOperativo nivel={1} titulo="Corregir tu pago" referencia={portal.titulo} descripcion="Cambia solo lo que hace falta y envíalo otra vez." />
    {reporte ? <section className={marco}>
      <Aviso tono="aviso">Esto falta: <span className="font-normal">{reporte.motivo}</span></Aviso>
      <Formulario key={reporte.id} portal={portal} valor={reporte.valor} anterior={reporte} ruta={`/api/mi-graduacion/reportes/${reporte.id}/correccion`} destino={{}} atras={() => aMiCompra(portal)} />
    </section> : <Vacio icono={Landmark} titulo="Ese pago ya no necesita corrección"><Boton onClick={() => aMiCompra(portal)}>Ver mi compra</Boton></Vacio>}
  </>;
}

export function Enviado({ portal, compras }: { portal: Portal; compras: Compras }) {
  const encontrado = [...compras.ventas, ...compras.pedidos].flatMap(uno => uno.reportes.map(reporte => ({ folio: uno.folio, reporte }))).find(({ reporte }) => String(reporte.id) === portal.valor('enviado'));
  return <section className="mx-auto grid w-full max-w-xl justify-items-center gap-4 rounded-2xl border border-border bg-card p-5 text-center sm:p-8">
    <EstadoOperativo tono="info"><Clock aria-hidden="true" />En verificación</EstadoOperativo>
    <h1 ref={portal.titulo} tabIndex={-1} className="font-heading text-2xl font-bold outline-none sm:text-3xl">Recibimos tu aviso de pago</h1>
    <p className="text-base">{encontrado && `${formatoCOP(encontrado.reporte.valor)} para ${encontrado.folio}. `}Buscamos el dinero en el banco y te contamos aquí en un día hábil.</p>
    <p className="text-base text-muted-foreground">Tu saldo cambia cuando lo confirmemos.</p>
    <Boton ancho onClick={() => aMiCompra(portal)}>Ver mi compra</Boton>
  </section>;
}
