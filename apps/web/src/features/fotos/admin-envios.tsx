import { useState, type FormEvent } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Check, Clock, HandHelping, MapPinOff, Printer, Truck, Undo2 } from 'lucide-react';
import { cuantasImpresas, direccionEscrita } from '@/features/graduandos/fotos-contrato';
import { recibido } from '@/features/graduandos/portal-contrato';
import { accesoPerdido, enviar, leer, parametros, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Aviso, AyudaModulo, Boton, Campo, CampoTexto, Dialogo, EstadoConsulta, Fila, SelectorVistas, Vacio } from '@/features/institucion/piezas';
import { Filtros } from '@/features/institucion/portal-comun';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { consultaViva, useDireccion, useRefrescarFotos } from './comun';
import { CLAVE_FOTOS, envios, type FilaDeEnvio, type VistaEnvio } from './contrato';

const RUTA = '/api/administracion/envios-de-fotos';
const vistas: readonly VistaEnvio[] = ['preparando', 'enviado', 'devuelto', 'entregado', 'sin_datos'];
type Paso = 'enviado' | 'entregado' | 'devuelto';
const VACIOS: Record<VistaEnvio, string> = { preparando: 'No hay envíos por preparar', enviado: 'No hay envíos en camino', devuelto: 'Ningún envío devuelto', entregado: 'Todavía no hay entregas', sin_datos: 'Nadie tiene la dirección pendiente' };

export default function AdminEnvios({ actorId }: { actorId: number }) {
  const { valor, pagina, ir } = useDireccion('envios');
  const vista = vistas.find(una => una === valor('vista')) ?? 'preparando';
  const buscar = valor('buscar');
  const [moviendo, mover] = useState<{ fila: FilaDeEnvio; paso: Paso } | null>(null);
  const consulta = useQuery({ queryKey: [CLAVE_FOTOS, actorId, 'envios', vista, buscar, pagina], placeholderData: keepPreviousData, ...consultaViva, queryFn: ({ signal }) => leer(`${RUTA}?${parametros({ vista, buscar, page: pagina })}`, envios, signal) });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data;
  const conteos = datos?.conteos;
  return <div className="grid gap-5">
    <EncabezadoOperativo nivel={1} titulo="Envíos" icono={Truck} ayuda={<AyudaModulo id="envios-admin" />} descripcion="Fotos impresas de compras pagadas." />
    <SelectorVistas etiqueta="Estado de los envíos" actual={vista} alElegir={id => ir({ vista: id })} opciones={[
      { id: 'preparando', nombre: 'Preparando', icono: Clock, cantidad: conteos?.preparando }, { id: 'enviado', nombre: 'Enviado', icono: Truck, cantidad: conteos?.enviado }, { id: 'devuelto', nombre: 'Devuelto', icono: Undo2, cantidad: conteos?.devuelto },
      { id: 'entregado', nombre: 'Entregado', icono: Check, cantidad: conteos?.entregado }, { id: 'sin_datos', nombre: 'Falta la dirección', icono: MapPinOff, cantidad: conteos?.sin_datos },
    ]} />
    <Filtros key={vista} etiqueta="Buscar envíos" buscar="Buscar" indicacion="Busca por nombre, documento, guía o ciudad" valorBuscar={buscar} aplicados={0} alCambiar={valores => ir({ vista, buscar: valores.buscar })} />
    <EstadoConsulta consulta={consulta} cargando="Buscando envíos…" />
    {datos && !consulta.isPlaceholderData && (datos.data.length === 0 ? <Vacio icono={Printer} titulo={buscar ? 'Nada coincide con esa búsqueda' : VACIOS[vista]}>{!buscar && vista === 'preparando' && 'Cuando un graduando pague y escriba su dirección, lo verás aquí.'}</Vacio>
      : <ul className="grid gap-4 lg:grid-cols-2">{datos.data.map(fila => <Envio key={fila.venta_id} fila={fila} mover={paso => mover({ fila, paso })} />)}</ul>)}
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} cambiar={page => ir({ vista, buscar, page })} />}
    {moviendo && <Mover key={moviendo.fila.venta_id + moviendo.paso} {...moviendo} cerrar={() => mover(null)} />}
  </div>;
}

function Envio({ fila, mover }: { fila: FilaDeEnvio; mover: (paso: Paso) => void }) {
  const { envio } = fila;
  const recoge = envio.modo === 'recoge';
  return <li className="grid content-start gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 [overflow-wrap:anywhere]"><h2 className="font-heading text-xl font-semibold">{fila.nombre}</h2><p className="text-base text-muted-foreground">{[fila.documento, cuantasImpresas(fila.impresas)].filter(Boolean).join(' · ')}</p><p className="text-base text-muted-foreground">{fila.institucion}, {fila.ceremonia}</p></div>
      {recoge && <EstadoOperativo tono="info"><HandHelping aria-hidden="true" />Las recoge</EstadoOperativo>}
    </div>
    {envio.estado === 'sin_datos' ? <p className="text-base">Pagó el {fechaColombiana(fila.desde)} y todavía no dice cómo recibirlas. Lo ve en su Inicio.</p> : <>
      <dl className="grid gap-4 sm:grid-cols-2">
        {!recoge && <><div className="sm:col-span-2"><Fila titulo="Dirección">{direccionEscrita(envio)}</Fila></div>{envio.indicaciones && <div className="sm:col-span-2"><Fila titulo="Indicaciones">{envio.indicaciones}</Fila></div>}
          <Fila titulo="Recibe">{envio.recibe}</Fila><Fila titulo="Celular">{envio.celular}</Fila></>}
        {envio.guia && <><Fila titulo="Transportadora">{envio.transportadora}</Fila><Fila titulo="Guía">{envio.guia}</Fila></>}
        {envio.entregado_a && <Fila titulo="Recibió">{envio.entregado_a}</Fila>}
        <Fila titulo="Desde">{fechaColombiana(fila.desde)}</Fila>
      </dl>
      {envio.estado === 'devuelto' && <Aviso tono="aviso">Se devolvió: <span className="font-normal">{envio.motivo} El graduando tiene que corregir la dirección.</span></Aviso>}
    </>}
    {envio.estado === 'preparando' && <div className="acciones">{recoge ? <Boton key="entregado" icono={Check} onClick={() => mover('entregado')}>Marcar entregado</Boton> : <Boton key="enviado" icono={Truck} onClick={() => mover('enviado')}>Marcar enviado</Boton>}</div>}
    {envio.estado === 'enviado' && <div className="acciones"><Boton key="devuelto" variante="outline" icono={Undo2} onClick={() => mover('devuelto')}>Se devolvió</Boton><Boton key="entregado" icono={Check} onClick={() => mover('entregado')}>Marcar entregado</Boton></div>}
  </li>;
}

const TEXTOS: Record<Paso, { titulo: string; descripcion: string; accion: string; hecho: string; sigue: string }> = {
  enviado: { titulo: '¿Con quién salió?', descripcion: 'Desde aquí el graduando ya no puede cambiar la dirección y ve el número de guía.', accion: 'Marcar enviado', hecho: 'Quedó como enviado.', sigue: 'El graduando ya ve la guía.' },
  entregado: { titulo: '¿Quién recibió?', descripcion: 'Escribe el nombre de quien recibió las fotos.', accion: 'Marcar entregado', hecho: 'Quedó como entregado.', sigue: 'Este envío está completo.' },
  devuelto: { titulo: '¿Por qué se devolvió?', descripcion: 'El graduando lee este motivo y corrige la dirección.', accion: 'Marcar devuelto', hecho: 'Quedó como devuelto.', sigue: 'El graduando ve el motivo y puede corregir la dirección.' },
};
const CAMPOS: Record<Paso, readonly { campo: string; etiqueta: string; indicacion: string; falta: string }[]> = {
  enviado: [{ campo: 'transportadora', etiqueta: 'Transportadora', indicacion: 'Escribe el nombre', falta: 'Escribe la transportadora.' }, { campo: 'guia', etiqueta: 'Número de guía', indicacion: 'Escribe el número', falta: 'Escribe el número de guía.' }],
  entregado: [{ campo: 'entregado_a', etiqueta: 'Quién recibió', indicacion: 'Escribe el nombre completo', falta: 'Escribe quién recibió.' }],
  devuelto: [{ campo: 'motivo', etiqueta: 'Motivo', indicacion: 'Escribe qué dijo la transportadora', falta: 'Escribe el motivo.' }],
};

function Mover({ fila, paso, cerrar }: { fila: FilaDeEnvio; paso: Paso; cerrar: () => void }) {
  const refrescar = useRefrescarFotos();
  const [datos, escribir] = useState<Record<string, string>>({});
  const [faltan, marcar] = useState<Record<string, string>>({});
  const envio = useEnvio<unknown>(() => { refrescar(); });
  const texto = TEXTOS[paso];
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    const vacios = Object.fromEntries(CAMPOS[paso].filter(({ campo }) => (datos[campo] ?? '').trim().length < (campo === 'motivo' ? 5 : 1)).map(({ campo, falta }) => [campo, falta]));
    marcar(vacios);
    if (Object.keys(vacios).length > 0) return;
    envio.enviar({ estado: paso, revision: fila.envio.revision, ...datos }, cuerpo => enviar(`${RUTA}/${fila.id}`, cuerpo, recibido, CAMPOS[paso].map(uno => uno.campo)), () => { avisar.exito(texto.hecho, texto.sigue); refrescar(); cerrar(); });
  }
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado || envio.incierto} titulo={texto.titulo} descripcion={`${fila.nombre}, ${cuantasImpresas(fila.impresas)}. ${texto.descripcion}`}>
    <form noValidate onSubmit={guardar} className="grid gap-4">
      {CAMPOS[paso].map(({ campo, etiqueta, indicacion }) => { const comunes = { etiqueta, indicacion, value: datos[campo] ?? '', error: faltan[campo] ?? envio.errores[campo], onChange: (evento: { target: { value: string } }) => { escribir({ ...datos, [campo]: evento.target.value }); marcar({}); } };
        return campo === 'motivo' ? <CampoTexto key={campo} maxLength={300} {...comunes} /> : <Campo key={campo} maxLength={campo === 'entregado_a' ? 150 : campo === 'guia' ? 60 : 80} {...comunes} />; })}
      <AccionesEnvio envio={envio} accion={texto.accion} peligro={paso === 'devuelto'} cancelar={envio.incierto ? undefined : cerrar} />
    </form>
  </Dialogo>;
}
