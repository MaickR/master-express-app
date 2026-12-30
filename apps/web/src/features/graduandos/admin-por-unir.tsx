import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Link2, MailWarning, UserRoundCheck, Users } from 'lucide-react';
import { z } from 'zod';
import { AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import type { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { CorregirCorreo } from '@/features/personal/corregir-correo';
import { accesoPerdido, enviar, leer, mensajeInstitucion, parametros, useEnvio } from '@/features/institucion/peticiones-http';
import { Aviso, AyudaModulo, Boton, Confirmacion, EstadoConsulta, Plegable, SelectorVistas, Vacio } from '@/features/institucion/piezas';
import { recibido } from './portal-contrato';

const RUTA = '/api/administracion/vinculos-graduandos';
const inscripcion = z.object({ institucion: z.string(), ciudad: z.string().nullable(), programa: z.string().nullable(), ceremonia: z.string(), fecha: z.string() });
const motivo = z.enum(['coincide', 'repetida', 'ya_unido', 'retirado', 'sin_documento', 'documento_distinto', 'otro_tipo', 'doble', 'sin_correo', 'correo_distinto', 'nombre_distinto']);
const posible = z.object({
  id: z.number().int(), nombre: z.string(), tipo_documento: z.string().nullable(), numero_documento: z.string().nullable(), correo: z.string().nullable(),
  motivos: z.array(motivo), otra_cuenta: z.object({ name: z.string(), email: z.string() }).nullable(), inscripciones: z.array(inscripcion),
});
const caso = z.object({
  cuenta: z.object({
    id: z.number().int(), nombre: z.string(), correo: z.string(), celular: z.string().nullable(), tipo_documento: z.string().nullable(), numero_documento: z.string().nullable(),
    acudiente: z.string().nullable(), creada_en: z.string().nullable(),
  }),
  busqueda: z.object({ institucion: z.string(), ciudad: z.string(), programa: z.string(), estado: z.string(), enviada_en: z.string() }).nullable(),
  posibles: z.array(posible),
});
const listado = z.object({
  data: z.array(caso), current_page: z.number(), last_page: z.number(), total: z.number(), from: z.number().nullable(), to: z.number().nullable(),
  conteos: z.object({ por_unir: z.number(), en_espera: z.number() }), coinciden: z.number(), unidas_solas_hoy: z.number(),
  correos_repetidos: z.object({ total: z.number(), grupos: z.array(z.object({ correo: z.string(), personas: z.array(z.object({ id: z.number(), nombre: z.string(), institucion: z.string().nullish() })) })) }),
});
const varias = z.object({ unidas: z.number(), sin_unir: z.number() });
type Caso = z.infer<typeof caso>;
type Posible = z.infer<typeof posible>;
type Navegar = (destino: string, filtro?: string | Record<string, string>) => void;

const MOTIVOS: Record<z.infer<typeof motivo>, [string, 'exito' | 'aviso' | 'error' | 'info']> = {
  coincide: ['Coincide en documento y correo', 'exito'], repetida: ['La misma persona, repetida', 'info'], ya_unido: ['Ya tiene otra cuenta', 'error'], retirado: ['Le retiraron este acceso', 'aviso'],
  sin_documento: ['El listado no trae documento', 'aviso'], documento_distinto: ['Documento distinto', 'error'], otro_tipo: ['Mismo número, otro tipo', 'aviso'],
  doble: ['Dos personas con ese número', 'aviso'], sin_correo: ['El listado no trae correo', 'aviso'], correo_distinto: ['Correo distinto', 'aviso'], nombre_distinto: ['Nombre distinto', 'aviso'],
};
const documento = (tipo: string | null, numero: string | null) => numero ? [tipo, numero].filter(Boolean).join(' ') : 'Sin documento';
const CLAVE = 'graduandos-por-unir';

export default function GraduandosPorUnir({ actorId, navegar }: { actorId: number; navegar: Navegar }) {
  const cliente = useQueryClient();
  const [vista, cambiarVista] = useState<'por_unir' | 'en_espera'>('por_unir');
  const [pagina, cambiarPagina] = useState(1);
  const [decision, decidir] = useState<{ caso: Caso; posible: Posible; unir: boolean } | null>(null);
  const [todas, unirTodas] = useState(false);
  const consulta = useQuery({
    queryKey: [CLAVE, actorId, vista, pagina], queryFn: ({ signal }) => leer(`${RUTA}/por-unir?${parametros({ vista, page: pagina })}`, listado, signal),
    placeholderData: keepPreviousData, retry: false, refetchInterval: 30000, refetchOnWindowFocus: 'always',
  });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data;
  const alFallar = (error: ErrorSesion) => {
    avisar.peligro('No se guardó.', mensajeInstitucion(error));
    void refrescar();
    return true;
  };
  const envio = useEnvio<unknown>(alFallar);
  const lote = useEnvio<z.infer<typeof varias>>(alFallar);
  const refrescar = () => Promise.all([CLAVE, 'resumen-operativo', 'vinculos-graduandos'].map(clave => cliente.invalidateQueries({ queryKey: [clave] })));

  function resolver() {
    if (!decision) return;
    const { caso: { cuenta }, posible: persona, unir } = decision;
    envio.enviarSinClave(() => enviar(RUTA + (unir ? '' : '/descartes'), { graduando_id: persona.id, cuenta_id: cuenta.id }, recibido), () => {
      if (unir) avisar.exito(`${cuenta.nombre} ya ve su graduación.`, 'Si fue un error, retira el acceso en «Vinculación de cuentas».');
      else avisar.exito('No se unió.', 'Si no queda nadie más por comparar, le pedimos que revise sus datos.');
      void refrescar();
    });
  }
  const unirLasQueCoinciden = () => lote.enviarSinClave(() => enviar(RUTA + '/coincidencias', { cantidad: datos?.coinciden ?? 0 }, varias), ({ unidas, sin_unir }) => {
    avisar.exito(unidas === 1 ? 'Se unió una cuenta.' : `Se unieron ${unidas} cuentas.`, sin_unir ? `${sin_unir} quedaron sin unir: alguien las cambió antes. Revísalas aquí.` : 'Cada persona ya ve su graduación.');
    void refrescar();
  });

  return <section aria-label="Graduandos por unir" className="grid gap-4">
    <EncabezadoOperativo titulo="Graduandos por unir" icono={UserRoundCheck} ayuda={<AyudaModulo id="graduandos-por-unir" />} descripcion="Compara lo que escribió la persona con el listado de su institución."
      acciones={datos && datos.coinciden > 0 && <Boton icono={Link2} disabled={lote.ocupado} onClick={() => unirTodas(true)}>Unir las que coinciden ({datos.coinciden})</Boton>} />
    {datos && datos.unidas_solas_hoy > 0 && <Aviso tono="exito">{datos.unidas_solas_hoy === 1 ? 'Una cuenta se unió sola hoy.' : `${datos.unidas_solas_hoy} cuentas se unieron solas hoy.`} <span className="font-normal">Coincidían el documento y el correo.</span></Aviso>}
    {datos && datos.correos_repetidos.total > 0 && <Plegable titulo={<span className="inline-flex items-center gap-2"><MailWarning aria-hidden="true" className="size-5 shrink-0 text-aviso" />
      {datos.correos_repetidos.total === 1 ? 'Un correo está repetido en el listado' : `${datos.correos_repetidos.total} correos están repetidos en el listado`}</span>}>
      <p className="mb-3 text-base text-muted-foreground">Con el mismo correo solo una persona puede crear su cuenta. Pídele otro a la segunda y corrígelo en su registro.</p>
      <ul className="grid gap-3 lg:grid-cols-2">{datos.correos_repetidos.grupos.map(grupo => <li key={grupo.correo} className="grid gap-2 rounded-lg border border-border p-3 text-base [overflow-wrap:anywhere]">
        <strong>{grupo.correo}</strong>
        <ul className="grid gap-1">{grupo.personas.map(persona => <li key={persona.id} className="flex flex-wrap items-center justify-between gap-2">
          <span>{persona.nombre}{persona.institucion && <span className="block text-sm text-muted-foreground">{persona.institucion}</span>}</span>
          <Boton variante="outline" className="w-auto" aria-label={'Abrir el registro de ' + persona.nombre} onClick={() => navegar('registros', { graduando_id: String(persona.id) })}>Abrir</Boton>
        </li>)}</ul>
      </li>)}</ul>
    </Plegable>}
    <SelectorVistas etiqueta="Qué ver" modo="vista" actual={vista} alElegir={id => { cambiarVista(id as typeof vista); cambiarPagina(1); }} opciones={[
      { id: 'por_unir', nombre: 'Por comparar', icono: Users, cantidad: datos?.conteos.por_unir }, { id: 'en_espera', nombre: 'En espera', icono: Clock, cantidad: datos?.conteos.en_espera },
    ]} />
    <EstadoConsulta consulta={consulta} cargando="Buscando a quién comparar…" />
    {datos && !consulta.isPlaceholderData && !datos.data.length && (vista === 'por_unir'
      ? <Vacio icono={UserRoundCheck} titulo="No queda nadie por comparar"><p>Cuando alguien se parezca a una persona del listado, aparece aquí.</p></Vacio>
      : <Vacio icono={Clock} titulo="Nadie está en espera"><p>Aquí quedan quienes buscaron su graduación y todavía no están en ningún listado. Se comparan otra vez con cada listado nuevo.</p></Vacio>)}
    {datos && !consulta.isPlaceholderData && <ul key={vista} className="aparece grid items-start gap-4 xl:grid-cols-2">{datos.data.map(fila => <li key={fila.cuenta.id} className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <Escribio caso={fila} />
      <div className="acciones"><CorregirCorreo cuentaId={fila.cuenta.id} nombre={fila.cuenta.nombre} correo={fila.cuenta.correo} alCambiar={() => { void refrescar(); }} /></div>
      {fila.posibles.map(persona => <EnElListado key={persona.id} persona={persona} ocupado={envio.ocupado} decidir={unir => decidir({ caso: fila, posible: persona, unir })} />)}
      {!fila.posibles.length && <p className="text-base text-muted-foreground">Todavía no aparece en ningún listado. Se compara otra vez cuando llegue uno nuevo.</p>}
    </li>)}</ul>}
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} cambiar={cambiarPagina} ocupado={consulta.isFetching} />}
    <Confirmacion amplia peligro={decision?.unir === false} abierta={decision !== null} cambiar={abierta => { if (!abierta) decidir(null); }} confirmar={resolver}
      titulo={decision?.unir ? `¿Unir a ${decision.caso.cuenta.nombre}?` : '¿No es la misma persona?'} accion={decision?.unir ? 'Unir' : 'No es la misma persona'}
      descripcion={decision?.unir ? `Verá la ceremonia y la compra de ${decision.posible.nombre}, ${documento(decision.posible.tipo_documento, decision.posible.numero_documento)}. Se puede deshacer.`
        : `La cuenta de ${decision?.caso.cuenta.nombre ?? ''} queda sin unir con ${decision?.posible.nombre ?? ''} y no te lo volvemos a proponer.`} />
    <Confirmacion amplia abierta={todas} cambiar={unirTodas} confirmar={unirLasQueCoinciden} accion={`Unir ${datos?.coinciden ?? ''}`}
      titulo={datos?.coinciden === 1 ? '¿Unir la cuenta que coincide?' : `¿Unir las ${datos?.coinciden ?? ''} cuentas que coinciden?`}
      descripcion="Tienen el mismo documento y el mismo correo que el listado. Cada persona verá su ceremonia y su compra." />
  </section>;
}

function Escribio({ caso: { cuenta, busqueda } }: { caso: Caso }) {
  return <div className="grid gap-3">
    <div className="flex items-center gap-3"><AvatarIniciales nombre={cuenta.nombre} /><h3 className="min-w-0 flex-1 font-heading text-xl font-semibold [overflow-wrap:anywhere]">{cuenta.nombre}</h3></div>
    <div className="text-base [overflow-wrap:anywhere]">
      <p className="text-sm text-muted-foreground">Escribió</p>
      <p className="font-semibold">{documento(cuenta.tipo_documento, cuenta.numero_documento)}</p><p>{cuenta.correo}</p>
      {busqueda ? <p>{[busqueda.institucion, busqueda.ciudad, busqueda.programa].join(' · ')}</p> : <p className="text-muted-foreground">Todavía no ha buscado su graduación</p>}
      <p className="text-sm text-muted-foreground">{[cuenta.celular && 'Celular ' + cuenta.celular, cuenta.acudiente && 'Acudiente: ' + cuenta.acudiente, busqueda ? 'Buscó el ' + fechaColombiana(busqueda.enviada_en) : cuenta.creada_en && 'Creó su cuenta el ' + fechaColombiana(cuenta.creada_en)].filter(Boolean).join(' · ')}</p>
    </div>
  </div>;
}

function EnElListado({ persona, ocupado, decidir }: { persona: Posible; ocupado: boolean; decidir: (unir: boolean) => void }) {
  return <div className="grid gap-3 border-t border-border pt-4 text-base">
    <div className="[overflow-wrap:anywhere]">
      <p className="text-sm text-muted-foreground">En el listado</p>
      <p className="font-semibold">{persona.nombre} · {documento(persona.tipo_documento, persona.numero_documento)}</p>
      <p>{persona.correo ?? 'Sin correo'}</p>
      {persona.inscripciones.map((fila, indice) => <p key={indice}>{[fila.institucion, fila.ciudad, fila.programa].filter(Boolean).join(' · ')}<span className="block text-sm text-muted-foreground">{fila.ceremonia} · {fechaColombiana(fila.fecha)}</span></p>)}
      {!persona.inscripciones.length && <p className="text-muted-foreground">Sin ceremonia todavía</p>}
      {persona.otra_cuenta && <p className="mt-2 rounded-lg bg-muted p-2">Hoy entra con la cuenta de {persona.otra_cuenta.name}, {persona.otra_cuenta.email}.</p>}
    </div>
    <div className="flex flex-wrap gap-2">{persona.motivos.map(clave => <EstadoOperativo key={clave} tono={MOTIVOS[clave][1]}>{MOTIVOS[clave][0]}</EstadoOperativo>)}</div>
    <div className="acciones">
      {!persona.otra_cuenta && <Boton key="unir" icono={Link2} disabled={ocupado} aria-label={'Unir con ' + persona.nombre} onClick={() => decidir(true)}>Unir</Boton>}
      <Boton key="descartar" variante="outline" disabled={ocupado} onClick={() => decidir(false)}>No es la misma persona</Boton>
    </div>
  </div>;
}
