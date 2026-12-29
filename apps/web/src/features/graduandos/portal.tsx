import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CircleUserRound, House, ShoppingBag } from 'lucide-react';
import type { Identidad } from '@/features/acceso/cliente-sesion';
import { accesoPerdido, leer } from '@/features/institucion/peticiones-http';
import { EstadoConsulta } from '@/features/institucion/piezas';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { Inicio } from './inicio';
import { MiCompra, ResumenCompra } from './mi-compra';
import { MiPerfil } from './mi-perfil-graduando';
import { CLAVE_GRADUANDO, type Destino, type Portal } from './portal-comun';
import { inicioPortal } from './portal-contrato';
import { BuscarGraduacion, PedirAutorizacion } from './unir-cuenta';

const secciones = [{ id: 'portal', destinos: [
  { id: 'inicio', label: 'Inicio', icon: House },
  { id: 'compra', label: 'Mi compra', icon: ShoppingBag },
  { id: 'perfil', label: 'Mi perfil', icon: CircleUserRound },
] }];

export default function PortalGraduando({ identidad }: { identidad: Identidad }) {
  const [direccion, fijar] = useSearchParams();
  const titulo = useRef<HTMLHeadingElement>(null);
  const cliente = useQueryClient();
  const consulta = useQuery({
    queryKey: [CLAVE_GRADUANDO, identidad.id, 'inicio'], queryFn: ({ signal }) => leer('/api/mi-graduacion', inicioPortal, signal),
    retry: false, networkMode: 'always', refetchInterval: 30000, refetchOnWindowFocus: 'always',
  });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data?.data;
  const valor = (clave: string) => direccion.get(clave) ?? '';
  const seccion = secciones[0].destinos.some(destino => destino.id === valor('seccion')) ? valor('seccion') : 'inicio';
  const ir = (destino: Destino) => fijar(new URLSearchParams(Object.entries(destino)
    .filter(([clave, dato]) => dato !== undefined && dato !== '' && !(clave === 'seccion' && dato === 'inicio')).map(([clave, dato]) => [clave, String(dato)])));

  const pantalla = [datos?.autorizacion.pendiente, datos?.union === 'unida', seccion, valor('buscar'), valor('ver'), valor('pagar'), valor('corregir'), valor('enviado')].join('|');
  useEffect(() => { titulo.current?.focus(); }, [pantalla]);

  const portal: Portal | null = datos ? {
    actorId: identidad.id, inicio: datos, titulo, valor, ir, refrescar: () => void cliente.invalidateQueries({ queryKey: [CLAVE_GRADUANDO, identidad.id] }),
  } : null;
  return <PanelOperativo grupos={secciones} activo={seccion} rol="Graduando" codigoRol="graduando" nombre={identidad.nombre} menuAbajo
    alSeleccionar={(id: string) => ir({ seccion: id })} alAbrirPerfil={() => ir({ seccion: 'perfil' })}>
    <div className="panel-pagina portal-institucional">
      <EstadoConsulta consulta={consulta} cargando="Abriendo tu portal…" />
      {portal && <div key={pantalla} className="aparece grid gap-5">
        {portal.inicio.autorizacion.pendiente ? <PedirAutorizacion portal={portal} />
          : seccion === 'perfil' ? <MiPerfil portal={portal} />
          : seccion === 'compra' && !valor('buscar') ? <MiCompra portal={portal} />
            : valor('buscar') && portal.inicio.union !== 'unida' ? <BuscarGraduacion portal={portal} /> : <Inicio portal={portal} compra={portal.inicio.union === 'unida' && <ResumenCompra portal={portal} />} />}
      </div>}
    </div>
  </PanelOperativo>;
}
