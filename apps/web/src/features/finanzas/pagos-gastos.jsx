import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Banknote, Info, RefreshCw, TriangleAlert, Clock, ReceiptText } from 'lucide-react';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from './cliente-gastos';
import { useConsultaFinanciera } from './consultas-finanzas';
import { Dato, enlace, FalloConsulta, Paginas, Tabla, tarjeta, titulo, useRestaurar } from './movimientos-finanzas';
import { contenidoPago } from './usar-pago-gasto';
import { CampoFecha } from '@/shared/components/campo-fecha';

const columnas = [['Concepto', '27%'], ['Categoría', '19%'], ['Fecha del gasto', '19%'], ['Valor', '15%', true], ['Acción', '20%']];
const hoyBogota = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date());
const fechaCivil = valor => valor.slice(0, 10);
const ocupada = fase => fase === 'enviando' || fase === 'consultando';

function Aviso({ tono = 'aviso', titulo: encabezado, children, referencia }) {
  const Icono = tono === 'info' ? Info : TriangleAlert;
  return <section className={'flex gap-3 rounded-xl p-4 ' + (tono === 'info' ? 'bg-info-suave text-info' : 'bg-aviso-suave text-aviso')}>
    <Icono aria-hidden className="mt-0.5 size-5 shrink-0" />
    <div className="min-w-0 space-y-1"><h2 ref={referencia} tabIndex={-1} className="font-bold">{encabezado}</h2><p role="status">{children}</p></div>
  </section>;
}

/** G01. Pendientes del contrato del servidor, sin filtros adicionales. */
function ListaPendientes({ nav }) {
  const { filtros, actorId, cambiar, abrir } = nav;
  const consulta = useConsultaFinanciera(actorId, 'gastos/pendientes', filtros.page ? { page: filtros.page } : {});
  const datos = consulta.isSuccess && consulta.data.disponible !== false ? consulta.data : null;
  useRestaurar(nav, !!datos);
  const cambiarPagina = page => {
    cambiar(page > 1 ? { page } : {});
    document.querySelector('[data-titulo-operativo]')?.focus();
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    if (datos && datos.last_page > 0 && datos.current_page > datos.last_page) cambiarPagina(datos.last_page);
  }, [datos?.current_page, datos?.last_page]);
  const presentar = fila => [
    <span key="concepto" className="font-semibold">{fila.concepto}</span>, fila.categoria, fechaColombiana(fechaCivil(fila.fecha)),
    formatoCOP(fila.importe_cop),
    fila.propio ? <EstadoOperativo key="propio" tono="info" frase>Debe registrarlo otra persona</EstadoOperativo>
      : <button key="pagar" id={fila.id} type="button" className={enlace + ' inline-flex items-center gap-1'} aria-label={'Registrar pago de ' + fila.concepto}
        onClick={() => abrir('gastos', { gasto: fila }, fila.id)}>Registrar pago<ArrowRight aria-hidden className="size-4" /></button>,
  ];
  return <>
    {consulta.isPending && <p role="status" className="rounded-xl border bg-card p-5">Consultando gastos pendientes…</p>}
    {consulta.isError && <FalloConsulta consulta={consulta} />}
    {consulta.isSuccess && !datos && <Aviso tono="info" titulo="Gastos no está disponible">Los pagos de gastos no se pueden consultar en este momento. Recaudos y Ventas siguen disponibles.</Aviso>}
    {datos && (datos.total === 0
      ? <p role="status" className="rounded-xl border bg-card p-8 text-center">Sin gastos pendientes de pago.</p>
      : datos.data.length > 0 && <>
        <Tabla etiqueta="Gastos pendientes de pago" columnas={columnas} filas={datos.data} presentar={presentar} />
        <Paginas datos={datos} cambiar={cambiarPagina} etiqueta="Paginación de gastos pendientes" />
      </>)}
  </>;
}

export function GastosPendientes({ nav }) {
  const lista = nav.filtros.lista === 'propios' ? 'propios' : 'pendientes';
  return <>
    <EncabezadoOperativo nivel={1} titulo="Gastos" icono={Banknote} descripcion="Revisa los gastos pendientes y consulta los pagos que registraste." ayuda={<AyudaModulo id="gastos-finanzas" />} />
    <Tabs value={lista} onValueChange={valor => nav.cambiar(valor === 'propios' ? { lista: 'propios' } : {})}>
      <TabsList aria-label="Consulta de gastos">
        <TabsTrigger value="pendientes"><Clock aria-hidden="true" />Pendientes de pago</TabsTrigger>
        <TabsTrigger value="propios"><ReceiptText aria-hidden="true" />Mis pagos registrados</TabsTrigger>
      </TabsList>
      <TabsContent value="pendientes" className="mt-4">{lista === 'pendientes' && <ListaPendientes nav={nav} />}</TabsContent>
      <TabsContent value="propios" className="mt-4">{lista === 'propios' && <PagosPropios nav={nav} />}</TabsContent>
    </Tabs>
  </>;
}

function PagosPropios({ nav }) {
  const { filtros, actorId, cambiar } = nav;
  const [elegida, elegir] = useState(null);
  const criterios = Object.fromEntries(Object.entries({ buscar: filtros.buscar, desde: filtros.desde, hasta: filtros.hasta, page: filtros.page }).filter(([, valor]) => valor));
  const consulta = useConsultaFinanciera(actorId, 'gastos/propios', criterios);
  const datos = consulta.isSuccess && consulta.data.disponible !== false ? consulta.data : null;
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(nuevos => cambiar({ ...nuevos, lista: 'propios' }));
  if (elegida) {
    return <Constancia constancia={elegida} gasto={elegida} volver={<Button variant="outline" onClick={() => elegir(null)}><ArrowLeft aria-hidden />Volver a mis pagos</Button>} />;
  }
  return <div className="space-y-4">
    <form aria-label="Filtrar mis pagos" {...formulario} className="panel-filtros">
      <label>Concepto<Input placeholder="Busca por concepto" name="buscar" type="search" maxLength={150} defaultValue={filtros.buscar} /></label>
      <label>Pago desde<CampoFecha name="desde" defaultValue={filtros.desde} /></label>
      <label>Pago hasta<CampoFecha name="hasta" defaultValue={filtros.hasta} /></label>
      {(modificado || filtros.buscar || filtros.desde || filtros.hasta) && <Button type="reset" variant="outline" onClick={evento => { evento.preventDefault(); for (const campo of evento.currentTarget.form.elements) if ('value' in campo) campo.value = ''; formulario.onReset(); }}>Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="col-span-full text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    {consulta.isPending && <p role="status">Consultando tus pagos…</p>}
    {consulta.isError && <FalloConsulta consulta={consulta} />}
    {consulta.isSuccess && !datos && <Aviso tono="info" titulo="Gastos no está disponible">Tus constancias no se pueden consultar en este momento.</Aviso>}
    {datos && (datos.data.length ? <>
      <Tabla etiqueta="Pagos registrados por tu cuenta" columnas={[['Concepto'], ['Pago'], ['Valor', true], ['']]}
        filas={datos.data} presentar={fila => [
          <span key="c" className="font-semibold">{fila.concepto}<span className="block text-xs font-normal text-muted-foreground">{fila.categoria}</span></span>,
          fechaColombiana(fila.fecha_pago), formatoCOP(fila.importe_cop),
          <button key="ver" type="button" className={enlace} onClick={() => elegir(fila)}>Ver constancia</button>,
        ]} />
      <Paginas datos={datos} cambiar={page => {
        const siguientes = { buscar: filtros.buscar, desde: filtros.desde, hasta: filtros.hasta, lista: 'propios' };
        if (page > 1) siguientes.page = page;
        cambiar(Object.fromEntries(Object.entries(siguientes).filter(([, valor]) => valor)));
      }} etiqueta="Paginación de mis pagos" />
    </> : <p role="status" className="rounded-xl border bg-card p-8 text-center">No hay pagos registrados por tu cuenta.</p>)}
  </div>;
}

function validar(valores) {
  const errores = {};
  const hoy = hoyBogota();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valores.fecha_pago)) errores.fecha_pago = 'Escribe la fecha en que se realizó el pago.';
  else if (valores.fecha_pago > hoy) errores.fecha_pago = 'La fecha de pago no puede ser posterior a hoy en Bogotá.';
  else if (valores.fecha_pago < '1000-01-01') errores.fecha_pago = 'Revisa la fecha de pago.';
  if (valores.medio.trim().length > 50) errores.medio = 'Escribe el medio en máximo 50 caracteres.';
  if (valores.referencia.trim().length > 120) errores.referencia = 'Escribe la referencia en máximo 120 caracteres.';
  return errores;
}

const servidor = {
  fecha_pago: 'Revisa la fecha de pago. Debe ser una fecha válida hasta hoy en Bogotá.',
  medio: 'Escribe el medio en máximo 50 caracteres.', referencia: 'Escribe la referencia en máximo 120 caracteres.',
};

function Constancia({ constancia, gasto, volver, referencia }) {
  return <>
    <EncabezadoOperativo nivel={1} titulo="Pago registrado" icono={Banknote} referencia={referencia}
      descripcion={(constancia.concepto ?? gasto.concepto) + ' · ' + (constancia.categoria ?? gasto.categoria)} acciones={volver} />
    <section className={tarjeta} aria-labelledby="pago-total"><h2 id="pago-total" className={titulo}>Pago total</h2>
      <dl>
        <Dato nombre="Valor">{formatoCOP(constancia.importe_cop)}</Dato>
        <Dato nombre="Fecha de pago">{fechaColombiana(constancia.fecha_pago)}</Dato>
        {constancia.medio && <Dato nombre="Medio">{constancia.medio}</Dato>}
        {constancia.referencia && <Dato nombre="Referencia">{constancia.referencia}</Dato>}
        <Dato nombre="Pago registrado por">{constancia.confirmador || 'Cuenta ' + constancia.confirmado_por}</Dato>
        <Dato nombre="Fecha de registro del pago">{fechaColombiana(constancia.confirmado_en)}</Dato>
      </dl>
      <p className="text-xs text-muted-foreground">El pago se refleja en Conciliación según su fecha de pago.</p>
    </section>
  </>;
}

/** G02 a G04 con E05 y E11. La revisión cotejada viaja oculta y el importe procede del servidor. */
export function PagoGasto({ nav, pago }) {
  const elegido = nav.seleccion.gasto;
  const consulta = useConsultaFinanciera(nav.actorId, 'gastos/pendientes', { gasto: elegido.id });
  const estado = pago.estado(elegido.id);
  const fase = estado?.fase;
  const [cotejado, cotejar] = useState(elegido);
  const [valores, cambiarValores] = useState(() => {
    const previo = estado?.cuerpo ?? nav.contexto?.borrador;
    return { fecha_pago: previo?.fecha_pago ?? hoyBogota(), medio: previo?.medio ?? '', referencia: previo?.referencia ?? '' };
  });
  const [errores, marcar] = useState({});
  const [abierta, abrir] = useState(false);
  const aviso = useRef(null);
  const resultado = useRef(null);
  const accion = useRef(null);
  const formulario = useRef(null);
  const veniaDe = useRef(fase);
  useEffect(() => {
    if (!ocupada(fase)) return undefined;
    document.body.dataset.operacion = 'activa';
    return () => { delete document.body.dataset.operacion; };
  }, [fase]);
  useEffect(() => {
    if (fase !== veniaDe.current && ocupada(veniaDe.current)) (resultado.current ?? aviso.current ?? accion.current)?.focus();
    veniaDe.current = fase;
  }, [fase]);

  const respuesta = consulta.isSuccess ? consulta.data : null;
  const sinGastos = respuesta?.disponible === false;
  const vigente = respuesta && !sinGastos ? respuesta.data[0] : undefined;
  const volver = <Button variant="outline" onClick={nav.volver}><ArrowLeft aria-hidden />Volver a gastos</Button>;
  const subtitulo = cotejado.concepto + ' · ' + cotejado.categoria;

  if (fase === 'pagado') return <Constancia constancia={estado.constancia} gasto={cotejado} volver={volver} referencia={resultado} />;
  if (elegido.propio || vigente?.propio) return <>
    <EncabezadoOperativo nivel={1} titulo="Registrar pago" icono={Banknote} descripcion={subtitulo} acciones={volver} ayuda={<AyudaModulo id="pago-gasto" />} />
    <Aviso tono="info" titulo="Debe registrarlo otra persona">Eres responsable de este gasto. Otra persona de Finanzas debe registrar su pago.</Aviso>
  </>;

  const enviada = Boolean(estado?.enviada) && fase !== 'volver-a-cotejar';
  const ausente = respuesta && !sinGastos && !vigente && !ocupada(fase);
  if (ausente && (!enviada || estado?.final)) return <>
    <EncabezadoOperativo nivel={1} titulo="Gastos" icono={Banknote} descripcion={subtitulo} />
    <Aviso titulo="Resultado por comprobar" referencia={aviso}>{estado?.final ? estado.mensaje
      : 'El gasto ya no figura entre los pendientes. Pudo registrarse en otra sesión o anularse en Administración. Solicita a Administración que lo verifique antes de continuar.'}</Aviso>
    <div>{volver}</div>
  </>;

  const cambio = fase === 'volver-a-cotejar' ? estado.vigente : (!enviada && vigente && vigente.revision !== cotejado.revision ? vigente : null);
  const editable = !enviada && !ocupada(fase) && !cambio;
  const mostrado = enviada ? estado.cuerpo : valores;
  const camposServidor = fase === 'rechazado' ? estado.campos ?? [] : [];
  const error = campo => errores[campo] ?? (camposServidor.includes(campo) ? servidor[campo] : '');

  function escribir(evento) {
    const nuevos = { ...valores, [evento.target.name]: evento.target.value };
    cambiarValores(nuevos);
    marcar(previos => ({ ...previos, [evento.target.name]: undefined }));
    nav.guardar({ borrador: nuevos });
  }
  function revisar(evento) {
    evento.preventDefault();
    const encontrados = validar(valores);
    marcar(encontrados);
    const primero = Object.keys(encontrados)[0];
    if (primero) {
      formulario.current?.elements[primero]?.focus();
      return;
    }
    abrir(true);
  }
  function adoptar() {
    cotejar({ ...cotejado, ...cambio });
    pago.olvidar(elegido.id);
    requestAnimationFrame(() => accion.current?.focus());
  }
  const objetivo = { id: elegido.id, propio: false };
  const confirmar = () => {
    abrir(false);
    void pago.actuar(objetivo, fase === 'reintentar' ? 'reintentar' : 'nueva', contenidoPago(cotejado.revision, valores));
  };
  const conexion = typeof navigator === 'undefined' || navigator.onLine;
  const extra = [mostrado.medio, mostrado.referencia && 'Referencia ' + mostrado.referencia].filter(Boolean).join(' · ');
  const importe = formatoCOP(cotejado.importe_cop);

  let estadoTexto = null;
  if (fase === 'enviando') estadoTexto = 'Registrando el pago…';
  else if (fase === 'consultando') estadoTexto = 'Consultando el estado del gasto…';
  // ! Cada acción usa su propio elemento: reutilizar el nodo convertiría un clic en envío del formulario.
  const pulsar = hacer => evento => { evento.preventDefault(); hacer(); };
  let boton;
  if (cambio) boton = <Button key="cotejar" ref={accion} type="button" variant="outline" onClick={pulsar(adoptar)}><RefreshCw aria-hidden />Revisar gasto</Button>;
  else if (ausente || fase === 'ausente') {
    boton = <Button key="recuperar" ref={accion} type="button" disabled={!conexion} onClick={pulsar(() => void pago.actuar(objetivo, 'recuperar'))}>
      <RefreshCw aria-hidden />Repetir el mismo registro</Button>;
  } else if (fase === 'incierto') {
    boton = <Button key="consultar" ref={accion} type="button" disabled={!conexion || estado.hasta > Date.now()} onClick={pulsar(() => void pago.actuar(objetivo, 'consultar'))}>
      <RefreshCw aria-hidden />Consultar estado</Button>;
  } else if (fase === 'reintentar') {
    boton = <Button key="reintentar" ref={accion} type="button" disabled={!conexion} onClick={pulsar(() => abrir(true))}><ArrowRight aria-hidden />Intentar nuevamente</Button>;
  } else boton = <Button key="revisar" ref={accion} type="submit" form="pago-gasto" disabled={ocupada(fase) || !conexion || !consulta.isSuccess || sinGastos}>
    <ArrowRight aria-hidden />Revisar pago</Button>;

  const avisoEstado = cambio ? { titulo: 'El gasto cambió', texto: estado?.mensaje ?? 'Comprueba el importe vigente antes de continuar. Conservamos los datos del formulario.' }
    : ausente || fase === 'ausente' ? { titulo: 'Resultado por comprobar', texto: estado?.mensaje ?? 'El gasto ya no figura entre los pendientes. Repetir el mismo registro envía otra vez la operación: completa el pago si no había llegado, o devuelve la misma constancia si ya se guardó. No crea otro pago.' }
      : ['incierto', 'reintentar', 'interrumpido', 'rechazado'].includes(fase) ? { titulo: fase === 'rechazado' || fase === 'interrumpido' ? 'El pago no se registró' : 'Resultado por comprobar', texto: estado.mensaje }
        : sinGastos ? { titulo: 'Gastos no está disponible', texto: 'No se puede registrar el pago en este momento. Verifica el movimiento antes de intentarlo de nuevo.' } : null;

  return <>
    <EncabezadoOperativo nivel={1} titulo="Registrar pago" icono={Banknote} descripcion={subtitulo} acciones={volver} ayuda={<AyudaModulo id="pago-gasto" />} />
    {avisoEstado && <Aviso titulo={avisoEstado.titulo} referencia={aviso}>{avisoEstado.texto}</Aviso>}
    {consulta.isError && !estado && <FalloConsulta consulta={consulta} />}
    <section className={tarjeta} aria-labelledby="pago-total"><h2 id="pago-total" className={titulo}>Pago total</h2>
      <dl>
        <Dato nombre="Fecha del gasto">{fechaColombiana(fechaCivil((cambio ?? cotejado).fecha))}</Dato>
        <Dato nombre="Valor del gasto">{formatoCOP((cambio ?? cotejado).importe_cop)}
          {cambio && cambio.importe_cop !== cotejado.importe_cop && <span className="block text-xs font-normal text-muted-foreground">Antes {importe}</span>}</Dato>
      </dl>
    </section>
    <form id="pago-gasto" ref={formulario} noValidate onSubmit={revisar} className={tarjeta} aria-labelledby="datos-pago">
      <h2 id="datos-pago" className={titulo}>Datos del pago realizado</h2>
      <fieldset disabled={!editable} className="grid items-start gap-3 sm:grid-cols-3">
        {[['fecha_pago', 'Fecha de pago', { max: hoyBogota(), min: '1000-01-01', required: true }],
          ['medio', 'Medio (opcional)', { maxLength: 50, autoComplete: 'off', placeholder: 'Escribe cómo se pagó' }],
          ['referencia', 'Referencia (opcional)', { maxLength: 120, autoComplete: 'off', inputMode: 'text', placeholder: 'Escribe el número del comprobante' }]].map(([campo, etiqueta, atributos]) => {
          const Control = campo === 'fecha_pago' ? CampoFecha : Input;
          return <label key={campo} className="grid min-w-0 gap-1.5 font-medium">{etiqueta}
            <Control name={campo} value={mostrado[campo] ?? ''} onChange={escribir} {...atributos}
              aria-invalid={Boolean(error(campo))} aria-describedby={error(campo) ? 'error-' + campo : undefined} />
            {error(campo) && <span id={'error-' + campo} className="mt-1 block text-sm font-normal text-error">{error(campo)}</span>}
          </label>;
        })}
      </fieldset>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p role={estadoTexto ? 'status' : undefined}>{estadoTexto ?? 'Esta acción deja constancia del pago realizado.'}</p>
          {!estadoTexto && editable && <p className="text-xs text-muted-foreground">Si pagaste un valor diferente, no lo registres y consulta a Administración.</p>}
        </div>
        <div className="w-full sm:w-auto [&>button]:w-full sm:[&>button]:w-auto">{boton}</div>
      </div>
    </form>
    {abierta && <ConfirmacionAccion abierta cambiar={abrir} titulo="Confirmar pago" accion="Registrar pago"
      descripcion={<>¿Confirmas el pago total de <strong>{importe}</strong> por <strong>{cotejado.concepto}</strong> con fecha de pago <strong>{fechaColombiana(mostrado.fecha_pago)}</strong>?</>}
      detalle={<div className="space-y-1 text-sm [overflow-wrap:anywhere]">
        {extra && <p className="font-semibold">{extra}</p>}
        <p className="text-muted-foreground">Registra un pago ya realizado. No transfiere dinero.</p>
      </div>}
      confirmar={confirmar} />}
  </>;
}
