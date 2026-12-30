import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Building2, CalendarDays, House, MessageSquareText, Users } from 'lucide-react';
import type { Identidad } from '@/features/acceso/cliente-sesion';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { Graduaciones } from './graduaciones';
import { Graduandos } from './graduandos';
import { Inicio } from './inicio';
import { MiInstitucion } from './mi-institucion';
import { PedirGraduacion, type Formulario } from './pedir-graduacion';
import { accesoPerdido, leer } from './peticiones-http';
import { CampoLista, EstadoConsulta } from './piezas';
import { CLAVE_PORTAL, type Portal, type Valores } from './portal-comun';
import { contextos } from './portal-contrato';
import { Solicitudes } from './solicitudes';
import { SubirListado } from './subir-listado';

const grupos = [
  { id: 'inicio', destinos: [{ id: 'inicio', label: 'Inicio', icon: House }] },
  { id: 'graduaciones', label: 'Graduaciones', icon: CalendarDays, destinos: [
    { id: 'graduaciones', label: 'Mis graduaciones', icon: CalendarDays },
    { id: 'solicitudes', label: 'Solicitudes', icon: MessageSquareText },
  ] },
  { id: 'graduandos', destinos: [{ id: 'graduandos', label: 'Graduandos', icon: Users }] },
  { id: 'institucion', destinos: [{ id: 'institucion', label: 'Mi institución', icon: Building2 }] },
];
const secciones = grupos.flatMap(grupo => grupo.destinos.map(destino => destino.id));

function conValores(parametros: URLSearchParams, valores: Valores) {
  for (const [clave, valor] of Object.entries(valores)) {
    if (valor === undefined || valor === '') parametros.delete(clave);
    else parametros.set(clave, String(valor));
  }
  return parametros;
}

export default function PortalInstitucion({ identidad }: { identidad: Identidad }) {
  const [direccion, fijar] = useSearchParams();
  const titulo = useRef<HTMLHeadingElement>(null);
  // * Lo escrito al pedir una graduación no se pierde por mirar otra sección.
  const pedido = useRef<{ institucion: number; formulario: Formulario } | null>(null);
  const consulta = useQuery({
    queryKey: [CLAVE_PORTAL, identidad.id, 'contextos'], queryFn: ({ signal }) => leer('/api/mi-institucion', contextos, signal),
    retry: false, networkMode: 'always', refetchInterval: 30000, refetchOnWindowFocus: 'always',
  });
  const instituciones = accesoPerdido(consulta.error) ? [] : consulta.data?.data ?? [];
  const valor = (clave: string) => direccion.get(clave) ?? '';
  const institucion = instituciones.find(fila => String(fila.id) === valor('de')) ?? instituciones[0];
  const seccion = secciones.includes(valor('seccion')) ? valor('seccion') : 'inicio';
  const actualizar = (cambios: Valores) => fijar(conValores(new URLSearchParams(direccion), cambios));
  const ir = (destino: Valores) => fijar(conValores(new URLSearchParams(valor('de') ? { de: valor('de') } : {}), { ...destino, seccion: destino.seccion === 'inicio' ? '' : destino.seccion }));

  // * Un filtro no es otra pantalla: el foco se queda en lo que se tocó.
  const pantalla = [institucion?.id, seccion, valor('graduacion'), valor('solicitud'), valor('pedir'), valor('subir')].join('|');
  const lista = Boolean(institucion);
  useEffect(() => { titulo.current?.focus(); }, [pantalla, lista]);

  const portal: Portal | null = institucion ? { actorId: identidad.id, institucion, titulo, ruta: '/api/mi-institucion/' + institucion.id, valor, actualizar, ir } : null;
  return <PanelOperativo grupos={grupos} activo={seccion} rol="Institución" codigoRol="institucion" nombre={identidad.nombre} entidad={institucion?.nombre} alSeleccionar={(id: string) => ir({ seccion: id })}>
    <div className="panel-pagina portal-institucional">
      {!portal && <EstadoConsulta consulta={consulta} cargando="Abriendo tu institución…" />}
      {portal && instituciones.length > 1 && <CampoLista etiqueta="Estás viendo" value={portal.institucion.id} onChange={evento => fijar({ de: evento.target.value, ...(seccion === 'inicio' ? {} : { seccion }) })} className="max-w-md">
        {instituciones.map(fila => <option key={fila.id} value={fila.id}>{[fila.nombre, fila.ciudad].filter(Boolean).join(' · ')}</option>)}
      </CampoLista>}
      {portal && <div key={pantalla} className="aparece grid gap-4">
        {valor('pedir')
          ? <PedirGraduacion portal={portal} guardado={pedido} />
          : valor('subir') ? <SubirListado portal={portal} /> : <>
            {seccion === 'inicio' && <Inicio portal={portal} nombre={identidad.nombre} />}
            {seccion === 'graduaciones' && <Graduaciones portal={portal} />}
            {seccion === 'graduandos' && <Graduandos portal={portal} />}
            {seccion === 'solicitudes' && <Solicitudes portal={portal} />}
            {seccion === 'institucion' && <MiInstitucion portal={portal} />}
          </>}
      </div>}
    </div>
  </PanelOperativo>;
}
