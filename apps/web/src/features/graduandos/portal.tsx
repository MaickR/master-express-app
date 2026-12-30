import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CircleHelp, CircleUserRound, GraduationCap, House, IdCard, Image as Foto, Images, KeyRound, Landmark, Package, ShoppingBag } from 'lucide-react';
import type { Identidad } from '@/features/acceso/cliente-sesion';
import { accesoPerdido, leer } from '@/features/institucion/peticiones-http';
import { EstadoConsulta } from '@/features/institucion/piezas';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { Ayuda } from './ayuda';
import { Inicio } from './inicio';
import { LoQueSigue } from './lo-que-sigue';
import { CorreoYContrasena, MiGraduacion, MisDatos } from './mi-perfil-graduando';
import { MisFotos } from './mis-fotos';
import { Pagos } from './mis-pagos';
import { Adquiridos, ConCompras } from './mis-paquetes';
import { Paquetes } from './paquetes';
import { CLAVE_GRADUANDO, type Destino, type Portal } from './portal-comun';
import { inicioPortal } from './portal-contrato';
import { BuscarGraduacion, PedirAutorizacion } from './unir-cuenta';

const grupos = [
  { id: 'inicio', destinos: [{ id: 'inicio', label: 'Inicio', icon: House }] },
  { id: 'fotos', destinos: [{ id: 'fotos', label: 'Mis fotos', icon: Foto }] },
  { id: 'mis-paquetes', label: 'Mis paquetes', icon: ShoppingBag, destinos: [
    { id: 'adquiridos', label: 'Adquiridos', icon: Package },
    { id: 'paquetes', label: 'Ver paquetes', icon: Images },
    { id: 'pagos', label: 'Mis pagos', icon: Landmark },
  ] },
  { id: 'mi-cuenta', label: 'Mi cuenta', icon: CircleUserRound, destinos: [
    { id: 'cuenta', label: 'Correo y contraseña', icon: KeyRound },
    { id: 'datos', label: 'Mis datos', icon: IdCard },
    { id: 'graduacion', label: 'Mi graduación', icon: GraduationCap },
  ] },
  { id: 'ayuda', destinos: [{ id: 'ayuda', label: 'Ayuda', icon: CircleHelp }] },
];
const secciones = grupos.flatMap(grupo => grupo.destinos.map(destino => destino.id));
// Las direcciones anteriores siguen sirviendo para quien las guardó.
const ANTERIORES: Record<string, string> = { compra: 'adquiridos', perfil: 'cuenta' };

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
  const pedida = ANTERIORES[valor('seccion')] ?? valor('seccion');
  const seccion = secciones.includes(pedida) ? pedida : 'inicio';
  const ir = (destino: Destino) => fijar(new URLSearchParams(Object.entries(destino)
    .filter(([clave, dato]) => dato !== undefined && dato !== '' && !(clave === 'seccion' && dato === 'inicio')).map(([clave, dato]) => [clave, String(dato)])));

  const pantalla = [datos?.autorizacion.pendiente, datos?.union === 'unida', seccion, valor('buscar'), valor('pagar'), valor('corregir'), valor('enviado'), valor('envio'), valor('nuevo'), valor('mensaje')].join('|');
  useEffect(() => { titulo.current?.focus(); }, [pantalla]);

  const portal: Portal | null = datos ? {
    actorId: identidad.id, inicio: datos, titulo, valor, ir, refrescar: () => void cliente.invalidateQueries({ queryKey: [CLAVE_GRADUANDO, identidad.id] }),
  } : null;

  // * Sin autorización no hay menú ni bienvenida: la pantalla es solo para decidir.
  if (portal?.inicio.autorizacion.pendiente) return <PedirAutorizacion portal={portal} />;
  return <PanelOperativo grupos={grupos} activo={seccion} rol="Graduando" codigoRol={portal ? 'graduando' : undefined} nombre={identidad.nombre}
    alSeleccionar={(id: string) => ir({ seccion: id })} alAbrirPerfil={() => ir({ seccion: 'cuenta' })}>
    <div className="panel-pagina portal-institucional">
      <EstadoConsulta consulta={consulta} cargando="Abriendo tu portal…" />
      {portal && <div key={pantalla} className="aparece grid gap-5">
        {seccion === 'cuenta' ? <CorreoYContrasena portal={portal} />
          : seccion === 'datos' ? <MisDatos portal={portal} />
            : seccion === 'graduacion' ? <MiGraduacion portal={portal} />
              : seccion === 'ayuda' ? <Ayuda portal={portal} />
              : valor('buscar') && portal.inicio.union !== 'unida' ? <BuscarGraduacion portal={portal} />
                : seccion === 'fotos' ? <MisFotos portal={portal} />
                : seccion === 'adquiridos' ? <ConCompras portal={portal} titulo="Mis paquetes" descripcion="Lo que compraste, lo que has pagado y lo que falta.">{compras => <Adquiridos portal={portal} compras={compras} />}</ConCompras>
                  : seccion === 'paquetes' ? <ConCompras portal={portal} titulo="Paquetes de fotos" descripcion="Elige uno y págalo. Después lo sigues en Mis paquetes.">{compras => <Paquetes portal={portal} compras={compras} />}</ConCompras>
                    : seccion === 'pagos' ? <Pagos portal={portal} />
                      : <Inicio portal={portal} sigue={<LoQueSigue portal={portal} />} />}
      </div>}
    </div>
  </PanelOperativo>;
}
