import { useState } from 'react';
import { CalendarDays, Check, ChevronRight, CircleCheck, Search, UsersRound, UserRoundX, Wallet } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import { Paginador } from '@/shared/components/paginador';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { leerComercial, useConsultaVendedor } from './consultas-vendedor';
import { maximoPersonas } from './venta-grupal';
import { EstadoConsulta } from './vistas-vendedor';

const cuantos = new Intl.NumberFormat('es-CO');

function Buscador({ etiqueta, indicacion, alBuscar, inicial }) {
  const { formulario } = useFiltrosAutomaticos(filtros => alBuscar(filtros.buscar ?? ''));
  return <form role="search" {...formulario}><label className="grid gap-1.5 text-sm font-medium">{etiqueta}
    <span className="relative block"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
      <Input name="buscar" type="search" className="min-h-12 ps-10 text-base" placeholder={indicacion} maxLength={150} defaultValue={inicial} /></span>
  </label></form>;
}

/** Primero la ceremonia: es lo que el vendedor tiene enfrente el día de la venta. */
export function ElegirCeremonia({ actorId, elegir }) {
  const [buscar, escribir] = useState('');
  const [programacion, ver] = useState('activa');
  const [pagina, cambiarPagina] = useState(1);
  const filtros = { por_pagina: 10, ...(programacion !== 'activa' && { programacion }), ...(buscar && { buscar }) };
  const consulta = useConsultaVendedor(actorId, ['ceremonias', { ...filtros, con_compra: 1 }, pagina],
    signal => leerComercial('ceremonias', signal, { ...filtros, con_compra: 1, page: pagina, cuenta_consulta: actorId }));
  const filas = consulta.datos?.data ?? [];
  return <div className="space-y-4">
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
      <Buscador etiqueta="Buscar ceremonia" indicacion="Busca por institución o ceremonia" alBuscar={texto => { escribir(texto); cambiarPagina(1); }} />
      <SelectorVistas etiqueta="Qué ceremonias ver" actual={programacion} alElegir={valor => { ver(valor); cambiarPagina(1); }}
        opciones={[{ id: 'activa', nombre: 'Próximas', icono: CalendarDays }, { id: 'pasada', nombre: 'Ya pasaron', icono: CircleCheck }]} />
    </div>
    <EstadoConsulta consulta={consulta} cargando="Buscando tus ceremonias…" vacio={programacion === 'pasada'
      ? consulta.local ? 'Para ver las que ya pasaron necesitas internet.' : 'No encontramos ceremonias pasadas.' : 'No encontramos ceremonias próximas. Mira también en «Ya pasaron».'} />
    <ul className="grid gap-3 md:grid-cols-2">{filas.map(ceremonia => {
      const total = ceremonia.inscripciones_asignadas;
      return <li key={ceremonia.id}><button type="button" className="opcion-tarjeta grid-cols-[minmax(0,1fr)_auto] items-center gap-3" onClick={() => elegir(ceremonia)}>
        <span className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
          <span className="block text-sm text-muted-foreground">{ceremonia.institucion}</span>
          <span className="block font-heading text-lg font-semibold leading-snug">{ceremonia.nombre}</span>
          <span className="block text-sm">{fechaColombiana(ceremonia.fecha)}{ceremonia.hora ? ' · ' + horaColombiana(ceremonia.hora) : ''}</span>
          <span className="block text-sm font-semibold">{total === 0 ? 'Sin graduandos en la lista todavía'
            : ceremonia.con_compra === undefined ? `${cuantos.format(total)} graduandos` : `${cuantos.format(ceremonia.con_compra)} de ${cuantos.format(total)} ya compraron`}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" />
      </button></li>;
    })}</ul>
    {consulta.datos && <Paginador pagina={pagina} ultima={consulta.datos.last_page} total={consulta.datos.total} desde={consulta.datos.from} hasta={consulta.datos.to}
      cambiar={cambiarPagina} ocupado={consulta.isFetching} etiqueta="Páginas de ceremonias" />}
  </div>;
}

const filtrosCompra = [
  { id: '', nombre: 'Todos', icono: UsersRound }, { id: 'sin-compra', nombre: 'Sin compra', icono: UserRoundX },
  { id: 'debe', nombre: 'Debe', icono: Wallet }, { id: 'pagado', nombre: 'Pagado', icono: CircleCheck },
];

function EstadoCompra({ persona }) {
  if (persona.comercializable === false) return <EstadoOperativo tono="neutro">En revisión</EstadoOperativo>;
  if (persona.compra === 'debe') return <EstadoOperativo tono="aviso">Debe</EstadoOperativo>;
  if (persona.compra === 'pagado') return <EstadoOperativo tono="exito">Pagado</EstadoOperativo>;
  return null;
}

/** Se marca a una persona o a varias. Lo elegido se conserva al buscar, filtrar o cambiar de página. */
export function ElegirPersonas({ actorId, ceremonia, elegidas, alternar, cobrar, registro }) {
  const [buscar, escribir] = useState('');
  const [compra, filtrar] = useState('');
  const [pagina, cambiarPagina] = useState(1);
  const filtros = { por_pagina: 10, ...(ceremonia && { ceremonia_id: String(ceremonia.id) }), ...(buscar && { buscar }), ...(compra && { compra }) };
  const consulta = useConsultaVendedor(actorId, ['graduandos', { ...filtros, con_compra: 1 }, pagina],
    signal => leerComercial('inscripciones', signal, { ...filtros, con_compra: 1, page: pagina, cuenta_consulta: actorId }));
  const filas = consulta.datos?.data ?? [];
  function marcar(persona) {
    if (!elegidas.has(String(persona.id)) && elegidas.size >= maximoPersonas) {
      avisar.precaucion(`Puedes vender a ${maximoPersonas} personas a la vez`, 'Termina esta venta y sigue con las demás.');
      return;
    }
    alternar(persona);
  }
  return <div className="space-y-4">
    <Buscador etiqueta="Buscar graduando" indicacion="Busca por nombre o documento" alBuscar={texto => { escribir(texto); cambiarPagina(1); }} />
    <div className="flex flex-wrap items-center justify-between gap-3">
      {consulta.local ? <p role="status" className="text-sm text-muted-foreground">Sin internet no podemos mostrar quién ya compró. Se comprueba al enviar.</p>
        : <SelectorVistas etiqueta="Filtrar por compra" actual={compra} opciones={filtrosCompra} alElegir={valor => { filtrar(valor); cambiarPagina(1); }} />}
      {registro}
    </div>
    <EstadoConsulta consulta={consulta} cargando="Buscando graduandos…" vacio={buscar ? 'No encontramos a nadie con ese nombre. Si se gradúa en esta ceremonia, regístralo y véndele.' : 'No hay graduandos en esta lista.'} />
    {filas.length > 0 && <ul className="grid gap-2" aria-label="Graduandos">{filas.map(persona => {
      const marcada = elegidas.has(String(persona.id));
      const vendible = persona.comercializable !== false;
      return <li key={persona.id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <button type="button" role="checkbox" aria-checked={marcada} disabled={!vendible} className="opcion-lista" onClick={() => marcar(persona)}>
          <span className="opcion-lista__marca"><Check aria-hidden="true" className="size-4" /></span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <span className="block font-semibold">{persona.nombre}</span>
            <span className="block text-sm text-muted-foreground">{[ceremonia ? null : persona.ceremonia, persona.programa, persona.revision_operativa === 'pendiente' ? 'Registro nuevo' : null].filter(Boolean).join(' · ')}</span>
            {!vendible && <span className="block text-sm">Administración lo está revisando.</span>}
          </span>
          <EstadoCompra persona={persona} />
        </button>
        {persona.venta_por_cobrar && <Button type="button" variant="outline" className="min-h-11" onClick={() => cobrar(persona.venta_por_cobrar)} aria-label={'Cobrar a ' + persona.nombre}>
          <Wallet aria-hidden="true" />Cobrar {formatoCOP(persona.por_cobrar_cop)}</Button>}
      </li>;
    })}</ul>}
    {consulta.datos && <Paginador pagina={pagina} ultima={consulta.datos.last_page} total={consulta.datos.total} desde={consulta.datos.from} hasta={consulta.datos.to}
      cambiar={cambiarPagina} ocupado={consulta.isFetching} etiqueta="Páginas de graduandos" />}
  </div>;
}
