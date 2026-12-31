import { avisar } from '@/shared/utils/avisar';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { AccionIcono, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { useConciliacion } from './conciliacion';
import { cloneElement, useId, useRef, useState, useSyncExternalStore } from 'react';
import { onlineManager, useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Pencil, Plus, Receipt, Wallet, XCircle } from 'lucide-react';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { CampoImporte } from '@/shared/components/campo-importe';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { Textarea } from '@/shared/ui/textarea';
import { formatoCOP, importeValido, operarGasto, usarListaGastos, usarOpcionesGastos } from './cliente-gastos';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { ListaMetricas } from '@/shared/components/metrica';

const campos = { concepto: '', categoria: '', descripcion: '', importe_cop: '', fecha: '', evento_id: '', ceremonia_id: '' };
const sinOpciones = { instituciones: [], eventos: [], categorias: [] };
const claseSelect = 'campo-base';
const escucharConexion = actualizar => onlineManager.subscribe(actualizar);
const leerConexion = () => onlineManager.isOnline();

function Campo({ etiqueta, error, children }) {
  const idError = useId();
  return (
    <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium">
      <span className="block">{etiqueta}</span>
      {cloneElement(children, { 'aria-describedby': error ? idError : undefined })}
      {error && <span id={idError} className="block text-error" role="alert">{error}</span>}
    </label>
  );
}

function Selector({ etiqueta, valor, cambiar, opciones, inicial, error, nombre }) {
  return (
    <Campo etiqueta={etiqueta} error={error}>
      <select name={nombre} className={claseSelect} value={valor} onChange={cambiar ? e => cambiar(e.target.value) : undefined} aria-invalid={Boolean(error)}>
        <option value="">{inicial}</option>
        {opciones.map(opcion => <option key={opcion.id} value={opcion.id}>{opcion.nombre}</option>)}
      </select>
    </Campo>
  );
}

export function FiltrosGastos({ cambiar, opciones, contexto }) {
  const [ambito, elegirAmbito] = useState(() => contexto ?? {});
  const eventos = opciones.eventos.filter(fila => !ambito.institucion_id || String(fila.institucion_id) === ambito.institucion_id);
  const evento = eventos.find(fila => String(fila.id) === ambito.evento_id);
  const ceremonias = evento?.ceremonias ?? eventos.flatMap(fila => fila.ceremonias.map(ceremonia => ({
    ...ceremonia, nombre: fila.nombre + ' · ' + ceremonia.nombre,
  })));
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(cambiar);

  function cambiarAmbito(eventoCambio) {
    const campo = eventoCambio.target.name;
    const campos = eventoCambio.currentTarget.elements;
    if (campo === 'institucion_id') campos.evento_id.value = '';
    if (campo === 'institucion_id' || campo === 'evento_id') campos.ceremonia_id.value = '';
    elegirAmbito({ institucion_id: campos.institucion_id.value, evento_id: campos.evento_id.value, ceremonia_id: campos.ceremonia_id.value });
    formulario.onChange(eventoCambio);
  }

  return (
    <form className="panel-filtros" {...formulario} onChange={cambiarAmbito}
      onReset={() => { elegirAmbito({}); formulario.onReset(); }} aria-label="Filtros de gastos">
      <Campo etiqueta="Gasto">
        <Input name="buscar" placeholder="Busca por nombre" type="search" maxLength={160} />
      </Campo>
      <Campo etiqueta="Desde"><CampoFecha name="desde" /></Campo>
      <Campo etiqueta="Hasta"><CampoFecha name="hasta" aria-invalid={rangoInvalido} /></Campo>
      <Selector cambiar={() => {}} valor={ambito.institucion_id ?? ""} nombre="institucion_id" etiqueta="Institución" opciones={opciones.instituciones} inicial="Todas" />
      <Selector cambiar={() => {}} valor={ambito.evento_id ?? ""} nombre="evento_id" etiqueta="Evento" opciones={eventos} inicial="Todos" />
      <Selector cambiar={() => {}} valor={ambito.ceremonia_id ?? ""} nombre="ceremonia_id" etiqueta="Ceremonia" opciones={ceremonias} inicial="Todas" />
      <Selector nombre="categoria" etiqueta="Categoría" inicial="Todas"
        opciones={opciones.categorias.map(nombre => ({ id: nombre, nombre }))} />
      <Selector nombre="estado" etiqueta="Estado" inicial="Todos"
        opciones={[{ id: 'registrado', nombre: 'Registrado' }, { id: 'anulado', nombre: 'Anulado' }]} />
      {(modificado || Object.values(ambito).some(Boolean)) && <Button type="reset" variant="outline" className="min-h-11 self-end">Limpiar filtros</Button>}
      {rangoInvalido && <p className="text-sm text-error sm:col-span-2" role="alert">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
  );
}

function EditorGasto({ actorId, operacion, cerrar, opciones, conectado }) {
  const { tipo, gasto } = operacion;
  const anulando = tipo === 'anular';
  const editando = tipo === 'editar';
  const titulo = anulando ? 'Anular gasto' : editando ? 'Editar gasto' : 'Nuevo gasto';
  const [datos, setDatos] = useState(() => gasto ? Object.fromEntries(Object.keys(campos).map(campo => [
    campo, String(gasto[campo] ?? ''),
  ])) : { ...campos, fecha: new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date()) });
  const [motivo, setMotivo] = useState('');
  const [errores, setErrores] = useState({});
  const [aviso, setAviso] = useState('');
  const [incierto, setIncierto] = useState(false);
  const operacionId = useRef(crypto.randomUUID());
  const importe = useRef(null);
  const cache = useQueryClient();
  const mutacion = useMutation({
    mutationFn: cuerpo => operarGasto(gasto?.id ?? null, anulando, cuerpo),
    networkMode: 'always',
    retry: false,
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['gastos', actorId] });
      cerrar(anulando ? 'El gasto se anuló.' : 'El gasto se guardó.', anulando ? 'Ya no suma. Queda en el historial con su motivo.' : 'Finanzas ya lo ve en los gastos por pagar.');
    },
    onError: error => {
      if (error instanceof ErrorSesion && error.estado === 422) {
        setIncierto(false);
        setErrores(Object.fromEntries(error.campos.map(campo => [campo, 'Revisa el valor de este campo.'])));
        setAviso('Revisa los datos indicados.');
      } else if (error instanceof ErrorSesion && error.estado === 409) {
        setIncierto(false);
        void cache.invalidateQueries({ queryKey: ['gastos', actorId] });
        setAviso(error.aviso || 'El gasto cambió. Ábrelo otra vez antes de continuar.');
      } else {
        setIncierto(true);
        setAviso('No se pudo confirmar la operación. Cuando tengas conexión, reintenta con los mismos datos.');
      }
    },
  });
  const cambiar = (campo, valor) => {
    setDatos(actual => ({ ...actual, [campo]: valor, ...(campo === 'evento_id' ? { ceremonia_id: '' } : {}) }));
    setErrores(actual => ({ ...actual, [campo]: undefined }));
  };
  const guardar = e => {
    e.preventDefault();
    if (!conectado || mutacion.isPending) return;
    setAviso('');
    setErrores({});
    if (!anulando && !importeValido(datos.importe_cop)) {
      setErrores({ importe_cop: 'Ingresa pesos enteros mayores a cero, sin separadores y dentro del límite permitido.' });
      importe.current?.focus();
      return;
    }

    const cuerpo = anulando ? { motivo: motivo.trim() } : {
      ...datos, concepto: datos.concepto.trim(), categoria: datos.categoria.trim(),
      descripcion: datos.descripcion.trim() || null, evento_id: datos.evento_id || null, ceremonia_id: datos.ceremonia_id || null,
    };
    if (anulando ? !cuerpo.motivo : !cuerpo.concepto || !cuerpo.categoria) {
      setAviso('Completa los campos requeridos.');
      return;
    }
    mutacion.mutate({ ...cuerpo, operation_id: operacionId.current, ...(gasto ? { revision: gasto.revision } : {}) });
  };
  const seleccion = opciones.eventos.find(evento => String(evento.id) === datos.evento_id);

  return (
    <Dialog open onOpenChange={abierto => { if (!abierto && !mutacion.isPending) cerrar(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto p-4 sm:p-6"
        onCloseAutoFocus={e => e.preventDefault()}>
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{anulando
            ? 'El gasto queda en el historial y deja de sumar en el total.'
            : 'Registra el importe en pesos colombianos y selecciona la relación si corresponde.'}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={guardar}>
          <fieldset disabled={mutacion.isPending || incierto} className="grid min-w-0 gap-3 sm:grid-cols-2">
            {anulando ? <>
              <p className="break-words font-semibold sm:col-span-2">{gasto.concepto} · {formatoCOP(gasto.importe_cop)}</p>
              <div className="sm:col-span-2">
                <Campo etiqueta="Motivo de anulación" error={errores.motivo}>
                  <Textarea required placeholder="Escribe por qué se anula" value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={500}
                    aria-invalid={Boolean(errores.motivo)} />
                </Campo>
              </div>
            </> : <>
              {[['concepto', 'Concepto', 160], ['categoria', 'Categoría', 80]].map(([clave, etiqueta, maximo]) => (
                <Campo key={clave} etiqueta={etiqueta} error={errores[clave]}>
                  <Input required placeholder={(clave === 'concepto' ? 'Escribe en qué se gastó' : 'Escribe la categoría')} value={datos[clave]} onChange={e => cambiar(clave, e.target.value)}
                    maxLength={maximo} aria-invalid={Boolean(errores[clave])} />
                </Campo>
              ))}
              <Campo etiqueta="Importe" error={errores.importe_cop}>
                <CampoImporte required placeholder="Escribe el importe" ref={importe} value={datos.importe_cop}
                  cambiar={valor => cambiar('importe_cop', valor)} aria-invalid={Boolean(errores.importe_cop)} />
              </Campo>
              <Campo etiqueta="Fecha del gasto" error={errores.fecha}>
                <CampoFecha required min="1000-01-01" max="9999-12-31" value={datos.fecha}
                  onChange={e => cambiar('fecha', e.target.value)} aria-invalid={Boolean(errores.fecha)} />
              </Campo>
              <Selector etiqueta="Evento del gasto" inicial="Gasto general" valor={datos.evento_id} error={errores.evento_id}
                opciones={opciones.eventos} cambiar={valor => cambiar('evento_id', valor)} />
              <Selector etiqueta="Ceremonia del gasto" inicial="Sin ceremonia" valor={datos.ceremonia_id} error={errores.ceremonia_id}
                opciones={seleccion?.ceremonias ?? []} cambiar={valor => cambiar('ceremonia_id', valor)} />
              <div className="sm:col-span-2">
                <Campo etiqueta="Descripción (opcional)" error={errores.descripcion}>
                  <Textarea placeholder="Escribe los detalles" value={datos.descripcion} maxLength={500} onChange={e => cambiar('descripcion', e.target.value)}
                    aria-invalid={Boolean(errores.descripcion)} />
                </Campo>
              </div>
            </>}
          </fieldset>
          {!conectado && <p role="status">Sin conexión. Podrás guardar cuando vuelvas a estar en línea.</p>}
          {aviso && <p role="alert" className="text-sm text-error">{aviso}</p>}
          <div className="acciones">
            <Button type="button" variant="outline" disabled={mutacion.isPending} onClick={() => cerrar()}>Cancelar</Button>
            <Button type="submit" variant={anulando ? 'destructive' : 'default'}
              disabled={mutacion.isPending || !conectado}>{mutacion.isPending ? 'Procesando…' : anulando ? 'Confirmar anulación' : 'Guardar gasto'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function GestionGastos({ actorId, contexto }) {
  const [filtros, setFiltros] = useState(() => contexto ?? {});
  const [pagina, setPagina] = useState(1);
  const [operacion, setOperacion] = useState(null);
  const nuevo = useRef(null);
  const activador = useRef(null);
  const conectado = useSyncExternalStore(escucharConexion, leerConexion);
  const lista = usarListaGastos(actorId, pagina, filtros);
  const conciliacion = useConciliacion(actorId);
  const corte = conciliacion.data?.disponible && !conciliacion.isError ? conciliacion.data : null;
  const consultaOpciones = usarOpcionesGastos(actorId, Boolean(lista.data));
  const opciones = consultaOpciones.data ?? sinOpciones;
  const datos = lista.isError ? undefined : lista.data;
  const indisponible = lista.error instanceof ErrorSesion && lista.error.estado === 503;

  const abrir = (e, tipo, gasto) => {
    activador.current = e.currentTarget;
    setOperacion({ tipo, gasto });
  };
  const cerrar = (mensaje, queSigue) => {
    setOperacion(null);
    if (mensaje) avisar.exito(mensaje, queSigue);
    requestAnimationFrame(() => {
      (activador.current?.isConnected ? activador.current : nuevo.current)?.focus();
    });
  };

  return (
    <div className="space-y-4">
      <EncabezadoOperativo ayuda={<AyudaModulo id="gastos-admin" />} titulo="Gastos" icono={Wallet} descripcion="Consulta los gastos de la operación y su estado de pago."
        acciones={!indisponible && <Button ref={nuevo} disabled={!datos || !consultaOpciones.data || !conectado}
          onClick={e => abrir(e, 'crear')}><Plus aria-hidden="true" /> Registrar gasto</Button>} />
      {datos && <section aria-labelledby="totales-gastos" className="space-y-2">
        <h3 id="totales-gastos" className="font-semibold">Resumen general</h3>
        <ListaMetricas className="grid-cols-2 xl:grid-cols-4" filas={[
          ['Registrados vigentes', datos.general.registrados_cop],
          ['Pagados', corte?.gastos_pagados_cop],
          ['Pendientes de pago', corte?.gastos_pendientes_cop],
          ['Anulados', datos.general.anulados_cop],
        ].map(([etiqueta, valor]) => [etiqueta, valor != null ? formatoCOP(valor) : conciliacion.isPending ? 'Cargando…' : 'Sin información'])} />
      </section>}
      {!conectado && <p role="status">Sin conexión. La información visible puede estar desactualizada.</p>}
      {!indisponible && <FiltrosGastos opciones={opciones} contexto={contexto} cambiar={nuevos => { setFiltros(nuevos); setPagina(1); }} />}
      {consultaOpciones.isError && <p role="alert">No se pudieron consultar las opciones de gastos. <Button variant="link"
        onClick={() => consultaOpciones.refetch()}>Volver a intentar</Button></p>}
      {lista.isError && <div role="alert">
        <p>{indisponible ? 'Los gastos todavía no están disponibles.' : 'No se pudieron consultar los gastos. Revisa el rango de fechas y vuelve a intentar.'}</p>
        <Button variant="outline" className="mt-2 min-h-11" onClick={() => lista.refetch()}>Volver a intentar</Button>
      </div>}
      {lista.isFetching && !datos && <p role="status">Cargando gastos…</p>}
      {datos && <>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold">Gastos registrados</h3>
          <p className="text-sm text-muted-foreground">{datos.total_registros} {datos.total_registros === 1 ? 'resultado' : 'resultados'}</p>
        </div>
        {Object.keys(filtros).length > 0 && <p className="text-sm text-muted-foreground">
          Importe filtrado · {formatoCOP(datos.filtrado.registrados_cop)} vigentes · {formatoCOP(datos.filtrado.anulados_cop)} anulados
        </p>}
        {datos.data.length === 0 && <div className="panel-estado"><p>No hay gastos para esta consulta.</p></div>}
        <ul className="grid gap-3 lg:grid-cols-2">
          {datos.data.map(gasto => (
            <li key={gasto.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card">
              <header className="flex items-start gap-3 border-b bg-muted/30 p-4">
                <span className="panel-indicador__icono shrink-0"><Receipt aria-hidden="true" className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <h4 className="break-words font-heading font-semibold">{gasto.concepto}</h4>
                  <p className="break-words text-sm text-muted-foreground">{gasto.categoria}</p>
                </div>
                <EstadoOperativo tono={gasto.estado === 'anulado' ? 'neutro' : gasto.fecha_pago ? 'exito' : 'aviso'}>
                  {gasto.estado === 'anulado' ? 'Anulado' : gasto.fecha_pago ? 'Pagado' : 'Pendiente de pago'}
                </EstadoOperativo>
              </header>
              <div className="grow space-y-2 p-4">
                <p className="break-words font-heading text-lg font-bold tabular-nums">{formatoCOP(gasto.importe_cop)}</p>
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="size-4 shrink-0" aria-hidden="true" />
                  <time dateTime={gasto.fecha}>{fechaColombiana(gasto.fecha)}</time></p>
                <dl className="grid gap-2 break-words text-sm sm:grid-cols-2">
                  {!gasto.institucion && <div><dt className="text-muted-foreground">Para qué</dt><dd>Gasto general</dd></div>}
                  {gasto.institucion && <div><dt className="text-muted-foreground">Institución</dt><dd>{gasto.institucion.nombre}</dd></div>}
                  {gasto.evento && <div><dt className="text-muted-foreground">Graduación</dt><dd>{fechaColombiana(gasto.evento.fecha)}{gasto.evento.lugar && ' · ' + gasto.evento.lugar}</dd></div>}
                  {gasto.ceremonia && <div><dt className="text-muted-foreground">Ceremonia</dt><dd>{gasto.ceremonia}</dd></div>}
                  {gasto.responsable && <div><dt className="text-muted-foreground">Lo registró</dt><dd>{gasto.responsable}</dd></div>}
                </dl>
                {gasto.descripcion && <p className="whitespace-pre-wrap break-words text-sm">{gasto.descripcion}</p>}
                {gasto.pago && <dl className="grid gap-2 break-words border-t pt-3 text-sm sm:grid-cols-2">
                  <div><dt className="text-muted-foreground">Se pagó el</dt><dd>{fechaColombiana(gasto.pago.fecha)}</dd></div>
                  {gasto.pago.medio && <div><dt className="text-muted-foreground">Cómo se pagó</dt><dd>{gasto.pago.medio}</dd></div>}
                  {gasto.pago.referencia && <div><dt className="text-muted-foreground">Comprobante</dt><dd>{gasto.pago.referencia}</dd></div>}
                  {gasto.pago.registro && <div><dt className="text-muted-foreground">Anotó el pago</dt><dd>{gasto.pago.registro}</dd></div>}
                </dl>}
                {gasto.estado === 'anulado' && gasto.motivo_anulacion && <p className="break-words border-t pt-3 text-sm"><span className="text-muted-foreground">Se anuló porque </span>{gasto.motivo_anulacion}</p>}
              </div>
              {gasto.estado === 'registrado' && !gasto.fecha_pago && <footer className="flex justify-end gap-1 border-t px-2 py-1">
                <AccionIcono etiqueta="Editar gasto" aria-label={'Editar gasto ' + gasto.concepto} icono={Pencil} aria-haspopup="dialog"
                  disabled={!conectado || !consultaOpciones.data} onClick={e => abrir(e, 'editar', gasto)} />
                <AccionIcono etiqueta="Anular gasto" aria-label={'Anular gasto ' + gasto.concepto} icono={XCircle} aria-haspopup="dialog"
                  disabled={!conectado} onClick={e => abrir(e, 'anular', gasto)} />
              </footer>}
            </li>
          ))}
        </ul>
        <Paginador pagina={pagina} ultima={datos.ultima_pagina} total={datos.total_registros} desde={datos.desde}
          hasta={datos.hasta} cambiar={setPagina} ocupado={lista.isFetching} etiqueta="Paginación de gastos" />
      </>}
      {operacion && <EditorGasto actorId={actorId} operacion={operacion} cerrar={cerrar} opciones={opciones} conectado={conectado} />}
    </div>
  );
}
