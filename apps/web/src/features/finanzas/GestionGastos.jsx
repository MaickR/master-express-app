import { cloneElement, useId, useRef, useState, useSyncExternalStore } from 'react';
import { onlineManager, useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, XCircle } from 'lucide-react';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import { formatoCOP, importeValido, operarGasto, usarListaGastos, usarOpcionesGastos } from './cliente-gastos';

const campos = { concepto: '', categoria: '', descripcion: '', importe_cop: '', fecha: '', evento_id: '', ceremonia_id: '' };
const sinOpciones = { instituciones: [], eventos: [], categorias: [] };
const claseSelect = 'min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const escucharConexion = actualizar => onlineManager.subscribe(actualizar);
const leerConexion = () => onlineManager.isOnline();

function Campo({ etiqueta, error, children }) {
  const idError = useId();
  return (
    <label className="min-w-0 space-y-1 text-sm font-medium">
      <span className="block">{etiqueta}</span>
      {cloneElement(children, { 'aria-describedby': error ? idError : undefined })}
      {error && <span id={idError} className="block text-error" role="alert">{error}</span>}
    </label>
  );
}

function Selector({ etiqueta, valor, cambiar, opciones, inicial, error }) {
  return (
    <Campo etiqueta={etiqueta} error={error}>
      <select className={claseSelect} value={valor} onChange={e => cambiar(e.target.value)} aria-invalid={Boolean(error)}>
        <option value="">{inicial}</option>
        {opciones.map(opcion => <option key={opcion.id} value={opcion.id}>{opcion.nombre}</option>)}
      </select>
    </Campo>
  );
}

export function FiltrosGastos({ filtros, cambiar, opciones }) {
  const [buscar, setBuscar] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const eventos = opciones.eventos.filter(fila => !filtros.institucion_id || String(fila.institucion_id) === filtros.institucion_id);
  const evento = eventos.find(fila => String(fila.id) === filtros.evento_id);
  const ceremonias = evento?.ceremonias ?? eventos.flatMap(fila => fila.ceremonias.map(ceremonia => ({
    ...ceremonia, nombre: fila.nombre + ' · ' + ceremonia.nombre,
  })));
  const aplicar = e => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.currentTarget));
    cambiar({ ...filtros, ...datos, buscar: buscar.trim() });
  };

  return (
    <form className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={aplicar} aria-label="Filtros de gastos">
      <Campo etiqueta="Concepto o referencia">
        <Input value={buscar} onChange={e => setBuscar(e.target.value)} maxLength={160} className="min-h-11" />
      </Campo>
      <Campo etiqueta="Desde"><Input className="min-h-11" type="date" name="desde" max={hasta || undefined}
        value={desde} onChange={e => setDesde(e.target.value)} /></Campo>
      <Campo etiqueta="Hasta"><Input className="min-h-11" type="date" name="hasta" min={desde || undefined}
        value={hasta} onChange={e => setHasta(e.target.value)} /></Campo>
      <Selector etiqueta="Institución" valor={filtros.institucion_id ?? ''} opciones={opciones.instituciones} inicial="Todas"
        cambiar={institucion_id => cambiar({ ...filtros, institucion_id, evento_id: '', ceremonia_id: '' })} />
      <Selector etiqueta="Evento" valor={filtros.evento_id ?? ''} opciones={eventos} inicial="Todos"
        cambiar={evento_id => cambiar({ ...filtros, evento_id, ceremonia_id: '' })} />
      <Selector etiqueta="Ceremonia" valor={filtros.ceremonia_id ?? ''} opciones={ceremonias} inicial="Todas"
        cambiar={ceremonia_id => cambiar({ ...filtros, ceremonia_id })} />
      <Selector etiqueta="Categoría" valor={filtros.categoria ?? ''} inicial="Todas"
        opciones={opciones.categorias.map(nombre => ({ id: nombre, nombre }))}
        cambiar={categoria => cambiar({ ...filtros, categoria })} />
      <Selector etiqueta="Estado" valor={filtros.estado ?? ''} inicial="Todos"
        opciones={[{ id: 'registrado', nombre: 'Registrado' }, { id: 'anulado', nombre: 'Anulado' }]}
        cambiar={estado => cambiar({ ...filtros, estado })} />
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" variant="outline" className="min-h-11">Aplicar filtros</Button>
        <Button type="button" variant="ghost" className="min-h-11"
          onClick={() => { setBuscar(''); setDesde(''); setHasta(''); cambiar({}); }}>Limpiar filtros</Button>
      </div>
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
      cerrar(anulando ? 'El gasto se anuló.' : 'El gasto se guardó.');
    },
    onError: error => {
      if (error instanceof ErrorSesion && error.estado === 422) {
        setIncierto(false);
        setErrores(Object.fromEntries(error.campos.map(campo => [campo, 'Revisa el valor de este campo.'])));
        setAviso('Revisa los datos indicados.');
      } else if (error instanceof ErrorSesion && error.estado === 409) {
        setIncierto(false);
        void cache.invalidateQueries({ queryKey: ['gastos', actorId] });
        setAviso(error.aviso || 'El gasto cambió. Abre el registro vigente antes de continuar.');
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
            ? 'El gasto quedará en el historial y saldrá del total vigente.'
            : 'Registra el importe en pesos colombianos y selecciona la relación si corresponde.'}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={guardar}>
          <fieldset disabled={mutacion.isPending || incierto} className="grid min-w-0 gap-3 sm:grid-cols-2">
            {anulando ? <>
              <p className="break-words font-semibold sm:col-span-2">{gasto.concepto} · {formatoCOP(gasto.importe_cop)}</p>
              <div className="sm:col-span-2">
                <Campo etiqueta="Motivo de anulación" error={errores.motivo}>
                  <Textarea required value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={500}
                    aria-invalid={Boolean(errores.motivo)} />
                </Campo>
              </div>
            </> : <>
              {[['concepto', 'Concepto', 160], ['categoria', 'Categoría', 80]].map(([clave, etiqueta, maximo]) => (
                <Campo key={clave} etiqueta={etiqueta} error={errores[clave]}>
                  <Input required className="min-h-11" value={datos[clave]} onChange={e => cambiar(clave, e.target.value)}
                    maxLength={maximo} aria-invalid={Boolean(errores[clave])} />
                </Campo>
              ))}
              <Campo etiqueta="Importe (COP)" error={errores.importe_cop}>
                <Input required ref={importe} type="text" inputMode="numeric" className="min-h-11" value={datos.importe_cop}
                  onChange={e => cambiar('importe_cop', e.target.value)} aria-invalid={Boolean(errores.importe_cop)} />
              </Campo>
              <Campo etiqueta="Fecha del gasto" error={errores.fecha}>
                <Input required className="min-h-11" type="date" min="1000-01-01" max="9999-12-31" value={datos.fecha}
                  onChange={e => cambiar('fecha', e.target.value)} aria-invalid={Boolean(errores.fecha)} />
              </Campo>
              <Selector etiqueta="Evento del gasto" inicial="Gasto general" valor={datos.evento_id} error={errores.evento_id}
                opciones={opciones.eventos} cambiar={valor => cambiar('evento_id', valor)} />
              <Selector etiqueta="Ceremonia del gasto" inicial="Sin ceremonia" valor={datos.ceremonia_id} error={errores.ceremonia_id}
                opciones={seleccion?.ceremonias ?? []} cambiar={valor => cambiar('ceremonia_id', valor)} />
              <div className="sm:col-span-2">
                <Campo etiqueta="Descripción (opcional)" error={errores.descripcion}>
                  <Textarea value={datos.descripcion} maxLength={500} onChange={e => cambiar('descripcion', e.target.value)}
                    aria-invalid={Boolean(errores.descripcion)} />
                </Campo>
              </div>
            </>}
          </fieldset>
          {!conectado && <p role="status">Sin conexión. Podrás guardar cuando vuelvas a estar en línea.</p>}
          {aviso && <p role="alert" className="text-sm text-error">{aviso}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className="min-h-11" disabled={mutacion.isPending} onClick={() => cerrar()}>Cancelar</Button>
            <Button type="submit" variant={anulando ? 'destructive' : 'default'} className="min-h-11"
              disabled={mutacion.isPending || !conectado}>{mutacion.isPending ? 'Procesando…' : anulando ? 'Confirmar anulación' : 'Guardar gasto'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function GestionGastos({ actorId }) {
  const [filtros, setFiltros] = useState({});
  const [pagina, setPagina] = useState(1);
  const [operacion, setOperacion] = useState(null);
  const [aviso, setAviso] = useState('');
  const nuevo = useRef(null);
  const activador = useRef(null);
  const conectado = useSyncExternalStore(escucharConexion, leerConexion);
  const lista = usarListaGastos(actorId, pagina, filtros);
  const consultaOpciones = usarOpcionesGastos(actorId, Boolean(lista.data));
  const opciones = consultaOpciones.data ?? sinOpciones;
  const datos = lista.isError ? undefined : lista.data;
  const indisponible = lista.error instanceof ErrorSesion && lista.error.estado === 503;

  const abrir = (e, tipo, gasto) => {
    activador.current = e.currentTarget;
    setAviso('');
    setOperacion({ tipo, gasto });
  };
  const cerrar = mensaje => {
    setOperacion(null);
    if (mensaje) setAviso(mensaje);
    requestAnimationFrame(() => {
      (activador.current?.isConnected ? activador.current : nuevo.current)?.focus();
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-2xl font-bold">Gastos</h2>
        {!indisponible && <Button ref={nuevo} className="min-h-11" disabled={!datos || !consultaOpciones.data || !conectado}
          onClick={e => abrir(e, 'crear')}><Plus aria-hidden="true" /> Nuevo gasto</Button>}
      </div>
      {!conectado && <p role="status">Sin conexión. La información visible puede estar desactualizada.</p>}
      {aviso && <p role="status" className="text-exito">{aviso}</p>}
      {!indisponible && <FiltrosGastos filtros={filtros} opciones={opciones} cambiar={nuevos => { setFiltros(nuevos); setPagina(1); }} />}
      {consultaOpciones.isError && <p role="alert">No se pudieron consultar las opciones de gastos. <Button variant="link"
        className="min-h-11" onClick={() => consultaOpciones.refetch()}>Volver a intentar</Button></p>}
      {lista.isError && <div role="alert">
        <p>{indisponible ? 'Los gastos todavía no están disponibles.' : 'No se pudieron consultar los gastos. Revisa el rango de fechas y vuelve a intentar.'}</p>
        <Button variant="outline" className="mt-2 min-h-11" onClick={() => lista.refetch()}>Volver a intentar</Button>
      </div>}
      {lista.isFetching && !datos && <p role="status">Cargando gastos…</p>}
      {datos && <>
        <dl className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2">
          {[
            ['Total general de gastos vigentes', datos.general.registrados_cop],
            ['Total filtrado de gastos vigentes', datos.filtrado.registrados_cop],
            ['Total general de gastos anulados', datos.general.anulados_cop],
            ['Total filtrado de gastos anulados', datos.filtrado.anulados_cop],
          ].map(([label, valor]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="break-words font-semibold tabular-nums">{formatoCOP(valor)}</dd>
            </div>
          ))}
        </dl>
        {datos.data.length === 0 && <div className="panel-estado"><p>No hay gastos para esta consulta.</p></div>}
        <ul className="space-y-2">
          {datos.data.map(gasto => (
            <li key={gasto.id}>
              <Card>
                <CardContent className="flex flex-wrap justify-between gap-3 p-3 sm:p-4">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="break-words font-semibold">{gasto.concepto}</p>
                    <p className="break-words text-sm text-muted-foreground">{gasto.categoria} · {gasto.fecha} · {gasto.fecha_pago ? 'Pagado el ' + gasto.fecha_pago : gasto.estado === 'anulado' ? 'Anulado' : 'Registrado'}</p>
                    <p className="break-words text-sm text-muted-foreground">
                      {gasto.institucion ? [gasto.institucion.nombre, gasto.ceremonia].filter(Boolean).join(' · ') : 'Gasto general'}
                    </p>
                    <details className="mt-1 text-sm">
                      <summary className="w-fit cursor-pointer py-3">Detalles</summary>
                      {gasto.descripcion && <p className="break-words">{gasto.descripcion}</p>}
                      <p className="break-all text-muted-foreground">Referencia {gasto.id}</p>
                    </details>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-1">
                    <p className="mr-2 break-words font-semibold tabular-nums">{formatoCOP(gasto.importe_cop)}</p>
                    {gasto.estado === 'registrado' && !gasto.fecha_pago && <>
                      <Button aria-label={'Editar gasto ' + gasto.concepto} className="size-11" size="icon" variant="ghost"
                        disabled={!conectado || !consultaOpciones.data} onClick={e => abrir(e, 'editar', gasto)}><Pencil aria-hidden="true" /></Button>
                      <Button aria-label={'Anular gasto ' + gasto.concepto} className="size-11" size="icon" variant="ghost"
                        disabled={!conectado} onClick={e => abrir(e, 'anular', gasto)}><XCircle aria-hidden="true" /></Button>
                    </>}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
        {Math.max(pagina, datos.ultima_pagina) > 1 && <nav aria-label="Paginación de gastos" className="flex flex-wrap items-center gap-3">
          <Button className="min-h-11" variant="outline" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</Button>
          <span>Página {pagina} de {datos.ultima_pagina}</span>
          <Button className="min-h-11" variant="outline" disabled={pagina >= datos.ultima_pagina} onClick={() => setPagina(pagina + 1)}>Siguiente</Button>
        </nav>}
      </>}
      {operacion && <EditorGasto actorId={actorId} operacion={operacion} cerrar={cerrar} opciones={opciones} conectado={conectado} />}
    </div>
  );
}
