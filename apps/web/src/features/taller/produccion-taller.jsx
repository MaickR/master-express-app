import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Factory, Shirt } from 'lucide-react';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { datosAutorizados, etiquetasFabricacion, intencionNueva, operarTaller, useTaller } from './cliente-taller';

const control = 'min-h-11 w-full rounded-md border bg-card px-3 text-base';
const primario = 'min-h-11 rounded-md bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-60';
const secundario = 'min-h-11 rounded-md border px-4 font-semibold';

function Aviso({ consulta }) {
  if (consulta.isPending) return <p role="status">Consultando…</p>;
  if (consulta.isError) {
    const red = consulta.error instanceof ErrorSesion && consulta.error.estado === 0;
    return <div role="alert" className="rounded-lg border border-error px-4 py-3 text-sm">
      <p>{red ? 'Sin conexión. Esta consulta no se actualizó.' : 'No se pudo consultar. Revisa la conexión y vuelve a intentar.'}</p>
      {!red && <button type="button" className={'mt-3 ' + secundario} onClick={() => void consulta.refetch()}>Reintentar</button>}
    </div>;
  }
  if (consulta.isFetching) return <p role="status" className="text-sm text-muted-foreground">Consultando cambios…</p>;
  return null;
}

function nombreArticulo(trabajo) {
  return [trabajo.articulo, trabajo.variante].filter(Boolean).join(' ');
}

function Saldos({ trabajo }) {
  const saldos = trabajo.saldos;
  return <div className="mt-3 flex flex-wrap gap-2">
    <EstadoOperativo tono="info" continuo>{`Confirmadas ${saldos.confirmadas ?? 0}`}</EstadoOperativo>
    <EstadoOperativo continuo>{`Por hacer ${saldos.por_hacer}`}</EstadoOperativo>
    <EstadoOperativo tono="aviso" continuo>{`En elaboración ${saldos.en_elaboracion}`}</EstadoOperativo>
    <EstadoOperativo tono="exito" continuo>{`Listas ${saldos.listas}`}</EstadoOperativo>
    <EstadoOperativo continuo>{`Pendientes ${saldos.pendientes}`}</EstadoOperativo>
    {saldos.avance && <EstadoOperativo tono="info" continuo>{`Avance ${saldos.avance}`}</EstadoOperativo>}
  </div>;
}

export function ColaProduccion({ actorId, filtros, alAbrir, alFiltrar, alPaginar, titulo }) {
  const consulta = useTaller(actorId, 'produccion', filtros, true);
  const datos = datosAutorizados(consulta);
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Producción" icono={Factory} ayuda={<AyudaModulo id="produccion-taller" />}
      descripcion="El trabajo más próximo al plazo aparece primero." acciones={
        <button type="button" className={secundario} onClick={() => alFiltrar({ vista: 'articulos', trabajo: '', q: '' })}>Artículos</button>
      } />
    <form className="flex flex-wrap items-end gap-3" onSubmit={evento => {
      evento.preventDefault();
      alFiltrar({ q: String(new FormData(evento.currentTarget).get('q') ?? '').trim(), page: '' });
    }}>
      <label className="grid min-w-[min(100%,16rem)] flex-1 gap-1 text-sm font-semibold" htmlFor="buscar-produccion">Institución, ceremonia o prenda
        <input id="buscar-produccion" name="q" defaultValue={filtros.q || ''} className={control} autoComplete="off" />
      </label>
      <button type="submit" className={primario}>Buscar</button>
    </form>
    <div className="flex flex-wrap gap-2">
      {[['','Todo'], ['pendiente','Pendientes'], ['listas','Listas'], ['revision','Por revisar'], ['riesgo','Riesgo'], ['sin_estimacion','Sin estimación']].map(([vista, etiqueta]) =>
        <button key={etiqueta} type="button" className={secundario} aria-pressed={(filtros.vista || '') === vista} onClick={() => alFiltrar({ vista, page: '' })}>{etiqueta}</button>)}
    </div>
    <Aviso consulta={consulta} />
    {datos?.total === 0 && <p className="rounded-xl border bg-card p-4">No hay trabajos con esos datos. Una necesidad confirmada aparece aquí.</p>}
    <div className="grid gap-3">{datos?.data.map(trabajo => <article key={trabajo.id} className="rounded-xl border bg-card p-4">
      <h2 className="break-words font-heading text-xl font-semibold">{nombreArticulo(trabajo) || trabajo.finalidad}</h2>
      <p className="mt-1 text-sm">{trabajo.institucion} · {trabajo.ceremonia}</p>
      <p className="mt-1 text-sm">Ceremonia {fechaColombiana(trabajo.fecha_ceremonia)} · {trabajo.plazo ? `Plazo ${fechaColombiana(trabajo.plazo)}` : 'Fecha por definir'}</p>
      {trabajo.responsable && <p className="text-sm">Responsable: {trabajo.responsable}</p>}
      <Saldos trabajo={trabajo} />
      <p className="mt-3 text-sm">{trabajo.estimacion.texto}</p>
      {trabajo.avisos.map(aviso => <p key={aviso.id} className="mt-2 text-sm" role="status">Aviso manual: {aviso.texto}</p>)}
      {trabajo.diferencias.map(texto => <p key={texto} className="mt-2 text-sm" role="status">{texto}</p>)}
      <button type="button" className={'mt-4 ' + primario} onClick={() => alAbrir(trabajo.id)}>Abrir trabajo</button>
    </article>)}</div>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to}
      ocupado={consulta.isFetching} etiqueta="Páginas de producción" cambiar={alPaginar} />}
  </>;
}

export function DetalleProduccion({ actorId, trabajoId, alVolver, titulo }) {
  const consulta = useTaller(actorId, 'produccion/' + trabajoId, {}, Boolean(trabajoId));
  const historial = useTaller(actorId, 'produccion/' + trabajoId + '/historial', {}, Boolean(trabajoId));
  const trabajo = datosAutorizados(consulta)?.data;
  return <>
    <button type="button" className="min-h-11 font-semibold underline" onClick={alVolver}>Volver a producción</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={trabajo ? nombreArticulo(trabajo) : 'Trabajo'} icono={Shirt} ayuda={<AyudaModulo id="avance-taller" />}
      descripcion={trabajo ? `${trabajo.institucion}. ${trabajo.ceremonia}. Ceremonia ${fechaColombiana(trabajo.fecha_ceremonia)}.` : 'Registra lo que acabas de terminar.'} />
    <Aviso consulta={consulta} />
    {trabajo && <>
      <p>{trabajo.plazo ? `Plazo de preparación ${fechaColombiana(trabajo.plazo)}` : 'Fecha por definir'}</p>
      {trabajo.responsable && <p>Responsable: {trabajo.responsable}</p>}
      {trabajo.referencia && <p className="text-sm text-muted-foreground">Referencia {trabajo.referencia}</p>}
      <Saldos trabajo={trabajo} />
      <p className="text-sm">Grupo colectivo: {trabajo.colectivo.listas} listas, {trabajo.colectivo.en_elaboracion} en elaboración y {trabajo.colectivo.por_hacer} por hacer.</p>
      <p className="text-sm">Personas identificadas: {trabajo.individual.listas} listas, {trabajo.individual.en_elaboracion} en elaboración y {trabajo.individual.por_hacer} por hacer.</p>
      <p role="status">{trabajo.estimacion.texto}</p>
      {trabajo.integridad === 'inconsistente' && <p role="alert">Las cantidades no cuadran. No registres otro avance hasta revisarlo.</p>}
      {trabajo.diferencias.map(texto => <p key={texto} role="status">{texto}</p>)}
      {trabajo.avisos.map(aviso => <p key={aviso.id} role="status">Aviso manual: {aviso.texto}. No indica una existencia controlada.</p>)}
      {trabajo.especificacion && <p>Especificación: {Object.entries(trabajo.especificacion).map(([clave, valor]) => `${clave} ${valor}`).join(', ')}</p>}
      {trabajo.integridad === 'consistente' && trabajo.saldos.confirmadas !== null && <>
        <Registrar trabajo={trabajo} actorId={actorId} />
        <CapacidadYAviso trabajo={trabajo} actorId={actorId} />
      </>}
      <h2 className="font-heading text-lg font-semibold">Historial</h2>
      <Aviso consulta={historial} />
      <ul className="grid gap-2">{datosAutorizados(historial)?.data.map(fila => <li key={fila.id} className="rounded-lg border bg-card p-3 text-sm">
        {fechaColombiana(fila.fecha.slice(0, 10))}: {fila.cantidad} de {etiquetasFabricacion[fila.origen]} a {etiquetasFabricacion[fila.destino]}. {fila.actor}.
      </li>)}</ul>
    </>}
  </>;
}

function Registrar({ trabajo, actorId }) {
  const cliente = useQueryClient();
  const [intencion, fijarIntencion] = useState(intencionNueva);
  const [cantidad, fijarCantidad] = useState('');
  const [ambito, fijarAmbito] = useState(trabajo.colectivo.en_elaboracion > 0 ? 'colectivo' : 'individual');
  const [personas, fijarPersonas] = useState([]);
  const [recibo, fijarRecibo] = useState(null);
  const [aviso, fijarAviso] = useState('');
  const elegibles = trabajo.asignaciones.filter(persona => persona.estado === 'en_elaboracion');
  const numero = ambito === 'individual'
    ? elegibles.filter(persona => personas.includes(persona.registro_id)).reduce((suma, persona) => suma + persona.cantidad, 0)
    : Number(cantidad);
  const disponible = ambito === 'individual'
    ? elegibles.reduce((suma, persona) => suma + persona.cantidad, 0)
    : trabajo.colectivo.en_elaboracion;
  const valido = Number.isInteger(numero) && numero >= 1 && numero <= disponible;
  const listas = trabajo.saldos.listas + (valido ? numero : 0);
  const enviar = useMutation({
    retry: false,
    mutationFn: () => operarTaller('/api/taller/renglones/' + trabajo.id + '/avances', {
      intencion, revision: trabajo.revision, ambito, origen: 'en_elaboracion', destino: 'lista', cantidad: numero,
      registros: ambito === 'individual' ? personas : [],
    }),
    onSuccess: async resultado => {
      fijarRecibo(resultado);
      fijarAviso('');
      fijarCantidad('');
      fijarPersonas([]);
      fijarIntencion(intencionNueva());
      await cliente.invalidateQueries({ queryKey: ['taller', actorId] });
    },
    onError: error => fijarAviso(error instanceof ErrorSesion && error.aviso ? error.aviso : 'No se pudo registrar. Puedes comprobar si ya quedó o repetir la misma operación.'),
  });
  return <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => { evento.preventDefault(); if (valido && !enviar.isPending) void enviar.mutate(); }}>
    <h2 className="font-heading text-lg font-semibold">Registrar unidades listas</h2>
    <p className="text-sm">Indica solo las que acabas de terminar. La ceremonia, la prenda y el responsable ya están definidos.</p>
    {trabajo.colectivo.en_elaboracion > 0 && elegibles.length > 0 && <div className="flex flex-wrap gap-2">
      <button type="button" className={secundario} aria-pressed={ambito === 'colectivo'} onClick={() => fijarAmbito('colectivo')}>Del grupo colectivo</button>
      <button type="button" className={secundario} aria-pressed={ambito === 'individual'} onClick={() => fijarAmbito('individual')}>De graduandos</button>
    </div>}
    {ambito === 'colectivo' && <label className="grid max-w-xs gap-1 text-sm font-semibold" htmlFor="cantidad-lista">Cantidad que acabas de terminar
      <input id="cantidad-lista" inputMode="numeric" className={control} value={cantidad} onChange={evento => fijarCantidad(evento.target.value.replace(/\D/g, ''))} />
    </label>}
    {ambito === 'individual' && <fieldset className="grid gap-2">
      <legend className="text-sm font-semibold">Personas atendidas</legend>
      {elegibles.length === 0 && <p>No hay prendas individuales en elaboración.</p>}
      {elegibles.map(persona => <label key={persona.registro_id} className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5" checked={personas.includes(persona.registro_id)} onChange={evento => fijarPersonas(actual => evento.target.checked ? [...actual, persona.registro_id] : actual.filter(id => id !== persona.registro_id))} />
        <span className="break-words">{persona.nombre}{persona.programa ? ` · ${persona.programa}` : ''}</span>
      </label>)}
    </fieldset>}
    <p role="status">{valido ? `Pasarán ${numero} de En elaboración a Listas. El avance quedaría en ${listas}/${trabajo.saldos.confirmadas}.` : `Hay ${disponible} en elaboración en este grupo.`}</p>
    <button type="submit" className={primario} disabled={!valido || enviar.isPending}>{enviar.isPending ? 'Registrando…' : 'Confirmar'}</button>
    {aviso && <div role="alert" className="grid gap-2">
      <p>{aviso}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secundario} onClick={() => void enviar.mutate()}>Repetir la misma operación</button>
        <button type="button" className={secundario} onClick={async () => {
          try {
            const signal = AbortSignal.timeout(15000);
            const respuesta = await solicitar('/api/taller/operaciones/' + intencion, signal);
            fijarRecibo(await respuesta.json());
            fijarAviso('');
          } catch (error) {
            fijarAviso(error instanceof ErrorSesion && error.estado === 404 ? 'Esa operación no quedó registrada. Puedes confirmarla de nuevo.' : 'Todavía no se pudo comprobar.');
          }
        }}>Comprobar resultado</button>
      </div>
    </div>}
    {recibo && <p role="status" className="rounded-lg border bg-card p-3">Constancia {recibo.constancia}. {recibo.resumen}</p>}
  </form>;
}

function CapacidadYAviso({ trabajo, actorId }) {
  const cliente = useQueryClient();
  const [intencion] = useState(intencionNueva);
  const [avisoIntencion] = useState(intencionNueva);
  const guardar = useMutation({
    retry: false,
    mutationFn: cuerpo => operarTaller('/api/taller/renglones/' + trabajo.id + cuerpo.ruta, cuerpo.datos),
    onSuccess: async () => { await cliente.invalidateQueries({ queryKey: ['taller', actorId] }); },
  });
  return <div className="grid gap-3 md:grid-cols-2">
    <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
      evento.preventDefault();
      const datos = new FormData(evento.currentTarget);
      const fechas = String(datos.get('jornadas') ?? '').split(',').map(fecha => fecha.trim()).filter(Boolean);
      void guardar.mutate({ ruta: '/capacidad', datos: {
        intencion, revision: trabajo.revision, nombre: String(datos.get('nombre') ?? ''), unidades_por_jornada: Number(datos.get('ritmo')), jornadas: fechas,
      } });
    }}>
      <h2 className="font-semibold">Capacidad declarada</h2>
      <p className="text-sm">Escribe el equipo y las jornadas que sí vas a trabajar. Si falta un dato, el resultado dirá Sin estimación.</p>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="equipo">Equipo o mesa<input id="equipo" name="nombre" className={control} required /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="ritmo">Unidades por jornada<input id="ritmo" name="ritmo" inputMode="numeric" className={control} required /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="jornadas">Jornadas, separadas por coma<input id="jornadas" name="jornadas" className={control} placeholder="2027-04-14, 2027-04-15" required /></label>
      <button type="submit" className={secundario} disabled={guardar.isPending}>Guardar capacidad</button>
    </form>
    <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
      evento.preventDefault();
      const texto = String(new FormData(evento.currentTarget).get('texto') ?? '').trim();
      void guardar.mutate({ ruta: '/avisos', datos: { intencion: avisoIntencion, revision: trabajo.revision, texto } });
    }}>
      <h2 className="font-semibold">Aviso manual de material</h2>
      <p className="text-sm">Este aviso no afirma existencias. Solo recuerda un faltante que todavía no se controla en inventario.</p>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="aviso-material">Qué falta<input id="aviso-material" name="texto" className={control} maxLength={240} required /></label>
      <button type="submit" className={secundario} disabled={guardar.isPending}>Publicar aviso</button>
    </form>
  </div>;
}

export function PreparacionCeremonia({ actorId, ceremoniaId }) {
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/necesidades', {}, true);
  const articulos = useTaller(actorId, 'articulos', { estado: 'activos', q: '' }, true);
  const responsables = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/responsables', {}, true);
  const cliente = useQueryClient();
  const guardar = useMutation({
    retry: false,
    mutationFn: cuerpo => operarTaller('/api/taller/ceremonias/' + ceremoniaId + '/necesidades', cuerpo),
    onSuccess: async () => { await cliente.invalidateQueries({ queryKey: ['taller', actorId] }); },
  });
  const datos = datosAutorizados(consulta);
  return <section className="grid gap-3">
    <h2 className="font-heading text-lg font-semibold">Preparación</h2>
    <p className="text-sm">Los inscritos, la estimación y las prendas confirmadas son cantidades distintas. Confirmar una necesidad no entrega ni crea inventario.</p>
    <Aviso consulta={consulta} />
    {datos?.data.length === 0 && <p className="rounded-xl border bg-card p-4">Esta ceremonia todavía no tiene prendas definidas.</p>}
    <ul className="grid gap-2">{datos?.data.map(fila => <li key={fila.id} className="rounded-xl border bg-card p-4">
      <p className="font-semibold">{nombreArticulo(fila) || fila.finalidad}</p>
      <p className="text-sm">{fila.estado_necesidad === 'confirmado' ? `Confirmadas ${fila.saldos.confirmadas}` : fila.estado_necesidad === 'no_requerido' ? 'No requerido' : 'Por definir'}</p>
    </li>)}</ul>
    <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
      evento.preventDefault();
      const formulario = new FormData(evento.currentTarget);
      void guardar.mutate({
        intencion: intencionNueva(), finalidad: String(formulario.get('finalidad') ?? ''),
        articulo_id: formulario.get('articulo') ? Number(formulario.get('articulo')) : null,
        estado: String(formulario.get('estado')), cantidad: formulario.get('cantidad') ? Number(formulario.get('cantidad')) : null,
        plazo: String(formulario.get('plazo') ?? '') || null, responsable_id: formulario.get('responsable') ? Number(formulario.get('responsable')) : null,
      });
    }}>
      <h3 className="font-semibold">Nueva necesidad</h3>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="finalidad">Para qué se prepara<input id="finalidad" name="finalidad" className={control} required /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="articulo-necesidad">Artículo
        <select id="articulo-necesidad" name="articulo" className={control}><option value="">Sin artículo todavía</option>
          {datosAutorizados(articulos)?.data.map(articulo => <option key={articulo.id} value={articulo.id}>{articulo.nombre}{articulo.variante ? ` · ${articulo.variante}` : ''} · {articulo.referencia}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="estado-necesidad">Decisión
        <select id="estado-necesidad" name="estado" className={control} defaultValue="por_definir">
          <option value="por_definir">Por definir</option><option value="no_requerido">No requerido</option><option value="confirmado">Confirmado</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="cantidad-necesidad">Cantidad confirmada<input id="cantidad-necesidad" name="cantidad" inputMode="numeric" className={control} /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="plazo-necesidad">Plazo de preparación<input id="plazo-necesidad" name="plazo" type="date" className={control} /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="responsable-necesidad">Responsable
        <select id="responsable-necesidad" name="responsable" className={control}><option value="">Sin responsable</option>
          {datosAutorizados(responsables)?.data.map(persona => <option key={persona.id} value={persona.id}>{persona.nombre}</option>)}
        </select>
      </label>
      <button type="submit" className={primario} disabled={guardar.isPending}>Guardar necesidad</button>
      {guardar.isError && <p role="alert">{guardar.error instanceof ErrorSesion && guardar.error.aviso ? guardar.error.aviso : 'Revisa el artículo, la cantidad y el estado.'}</p>}
    </form>
  </section>;
}

export function ArticulosPreparacion({ actorId, titulo, alVolver }) {
  const [busqueda, fijarBusqueda] = useState('');
  const consulta = useTaller(actorId, 'articulos', { q: busqueda, estado: 'todos' }, true);
  const cliente = useQueryClient();
  const guardar = useMutation({
    retry: false,
    mutationFn: cuerpo => operarTaller('/api/taller/articulos', cuerpo),
    onSuccess: async () => { await cliente.invalidateQueries({ queryKey: ['taller', actorId] }); },
  });
  const datos = datosAutorizados(consulta);
  return <>
    <button type="button" className="min-h-11 font-semibold underline" onClick={alVolver}>Volver a producción</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Artículos" icono={Shirt} ayuda={<AyudaModulo id="articulos-taller" />}
      descripcion="Identifica la prenda antes de confirmar una necesidad. Un artículo inactivo conserva su historial." />
    <form className="flex flex-wrap items-end gap-3" onSubmit={evento => { evento.preventDefault(); fijarBusqueda(String(new FormData(evento.currentTarget).get('q') ?? '').trim()); }}>
      <label className="grid min-w-[min(100%,16rem)] flex-1 gap-1 text-sm font-semibold" htmlFor="buscar-articulo">Nombre o referencia
        <input id="buscar-articulo" name="q" className={control} autoComplete="off" />
      </label>
      <button type="submit" className={primario}>Buscar</button>
    </form>
    <Aviso consulta={consulta} />
    <ul className="grid gap-2">{datos?.data.map(articulo => <li key={articulo.id} className="rounded-xl border bg-card p-4">
      <p className="font-semibold">{articulo.nombre}{articulo.variante ? ` · ${articulo.variante}` : ''}</p>
      <p className="text-sm">Referencia {articulo.referencia} · {articulo.unidad} · {articulo.activo ? 'Activo' : 'Inactivo'}</p>
    </li>)}</ul>
    <form className="grid gap-3 rounded-xl border bg-card p-4" onSubmit={evento => {
      evento.preventDefault();
      const formulario = new FormData(evento.currentTarget);
      const campos = ['color', 'talla', 'medida_prenda', 'bordado', 'texto'].filter(campo => formulario.get(campo) === 'on');
      void guardar.mutate({
        intencion: intencionNueva(), nombre: String(formulario.get('nombre') ?? ''), referencia: String(formulario.get('referencia') ?? ''),
        variante: String(formulario.get('variante') ?? ''), unidad_base: String(formulario.get('unidad') ?? 'pieza'),
        modalidad: String(formulario.get('modalidad')), campos,
      });
    }}>
      <h2 className="font-semibold">Nuevo artículo</h2>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="nombre-articulo">Nombre<input id="nombre-articulo" name="nombre" className={control} required /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="referencia-articulo">Referencia<input id="referencia-articulo" name="referencia" className={control} required /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="variante-articulo">Variante<input id="variante-articulo" name="variante" className={control} /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="unidad-articulo">Unidad<input id="unidad-articulo" name="unidad" className={control} defaultValue="pieza" required /></label>
      <label className="grid gap-1 text-sm font-semibold" htmlFor="modalidad-articulo">Modalidad
        <select id="modalidad-articulo" name="modalidad" className={control} defaultValue="personalizado">
          <option value="personalizado">Personalizado</option><option value="elaborado">Elaborado</option><option value="reutilizable">Reutilizable</option><option value="consumible">Consumible</option><option value="terminado">Terminado</option>
        </select>
      </label>
      <fieldset className="flex flex-wrap gap-3"><legend className="text-sm font-semibold">Campos que aplican</legend>
        {[['color','Color'], ['talla','Talla'], ['medida_prenda','Medida de la prenda'], ['bordado','Bordado'], ['texto','Texto']].map(([campo, etiqueta]) =>
          <label key={campo} className="flex min-h-11 items-center gap-2"><input type="checkbox" name={campo} className="size-5" />{etiqueta}</label>)}
      </fieldset>
      <button type="submit" className={primario} disabled={guardar.isPending}>Crear artículo</button>
      {guardar.isError && <p role="alert">{guardar.error instanceof ErrorSesion && guardar.error.aviso ? guardar.error.aviso : 'Revisa el nombre y la referencia.'}</p>}
    </form>
  </>;
}

export function PrendasDePersona({ actorId, ceremoniaId, registroId }) {
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/inscritos/' + registroId + '/preparacion', {}, Boolean(ceremoniaId && registroId));
  const datos = datosAutorizados(consulta)?.data;
  if (!datos) return <Aviso consulta={consulta} />;
  return <section className="grid gap-2">
    <h2 className="font-semibold">Prendas de esta inscripción</h2>
    {datos.aviso && <p role="status">{datos.aviso}</p>}
    {datos.prendas.length === 0 && !datos.aviso && <p>Todavía no tiene prendas asignadas. El trabajo colectivo no se inventa como prenda de una persona.</p>}
    <ul className="grid gap-2">{datos.prendas.map(prenda => <li key={prenda.id} className="rounded-lg border p-3">
      <p className="font-semibold">{prenda.articulo}{prenda.variante ? ` · ${prenda.variante}` : ''}</p>
      <p className="text-sm">{etiquetasFabricacion[prenda.estado] || prenda.estado} · {prenda.cantidad}</p>
    </li>)}</ul>
  </section>;
}
