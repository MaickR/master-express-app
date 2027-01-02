import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Boxes, CalendarCheck, CalendarDays, CircleCheck, Home, PackageCheck, Scissors, ScrollText, Undo2, Wrench } from 'lucide-react';
import { nombreHumano } from '@/features/acceso/nombre-humano';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { Danadas, Guardadas, ListaDePrendas, Movimientos } from './bodega-taller';
import { esquemas } from './bodega-piezas';
import { FichaDeCeremonia, Pasadas, Proximas } from './ceremonias-taller';
import { datosAutorizados, useTaller } from './cliente-taller';
import { cerrarConfirmacion, contarPendientes, PendientesDeComprobar, useConfirmacionesDe } from './escritura-taller';
import { Inicio } from './inicio-taller';
import { VentanaDeTrabajo } from './operaciones-taller';
import { pantallaDe, tareasDe } from './tareas-taller';
import { Entregas, Produccion } from './trabajo-taller';

// * En celular la barra de abajo abre la primera sección de cada grupo, y las pestañas de la pantalla llevan a las otras.
const grupo = (id, label, icon, secciones) => ({ id, label, icon, directo: true, destinos: secciones.map(([vista, nombre, icono]) => ({ id: vista ? id + '/' + vista : id, label: nombre, icon: icono })) });
const GRUPOS = [
  grupo('ceremonias', 'Ceremonias', CalendarDays, [['', 'Próximas', CalendarDays], ['pasadas', 'Pasadas', CalendarCheck]]),
  grupo('produccion', 'Producción', Scissors, [['', 'Por hacer', Scissors], ['terminadas', 'Terminadas', CircleCheck]]),
  grupo('entregas', 'Entregas', PackageCheck, [['', 'Por entregar', PackageCheck], ['por-recibir', 'Por recibir', Undo2]]),
  grupo('bodega', 'Bodega', Boxes, [['', 'Prendas guardadas', Boxes], ['danadas', 'Dañadas', Wrench], ['movimientos', 'Entradas y salidas', ScrollText]]),
];

export default function PanelTaller({ identidad }) {
  const [parametros, fijarParametros] = useSearchParams();
  const titulo = useRef(null);
  const [abierta, abrirVentana] = useState(null);
  // * Lo que cambió en el pedido que se acaba de ver: el servidor ya no lo repite.
  const [visto, recordar] = useState(null);
  const leer = clave => parametros.get(clave) ?? '';
  const pantalla = pantallaDe(leer);
  const { seccion, vista, ceremonia = '', trabajo = '', movimiento = '' } = pantalla;
  const disponible = identidad.roles.includes('inventario') && !identidad.cambio_clave_pendiente;
  useConfirmacionesDe(identidad.id);

  const ir = destino => fijarParametros(new URLSearchParams(Object.entries(destino).filter(([, valor]) => valor).map(([clave, valor]) => [clave, String(valor)])));
  /** Cambia un filtro de la misma pantalla y conserva los demás. */
  const actualizar = cambios => ir({ ...Object.fromEntries(['q', 'tipo', 'ubicacion', 'pagina', 'de', 'movimiento', 'tarea'].map(clave => [clave, leer(clave)])), seccion, vista, ceremonia, ...cambios });
  const verCeremonia = id => ir({ seccion: 'ceremonias', ceremonia: id });

  const tablero = useTaller(identidad.id, 'tablero', {}, esquemas.tablero, disponible);
  const ceremonias = datosAutorizados(tablero)?.data;
  const tareas = ceremonias && tareasDe(ceremonias);

  // * Un enlace anterior a un trabajo abre la ceremonia que lo tiene.
  const delTrabajo = trabajo && ceremonias?.find(una => una.prendas.some(prenda => String(prenda.renglon_id) === trabajo));
  useEffect(() => { if (trabajo && ceremonias) fijarParametros(new URLSearchParams(delTrabajo ? { seccion: 'ceremonias', ceremonia: String(delTrabajo.ceremonia_id) } : { seccion: 'produccion' }), { replace: true }); }, [trabajo, Boolean(ceremonias)]);

  const destino = [seccion, vista, ceremonia, movimiento].join('|');
  useEffect(() => { titulo.current?.focus(); }, [destino]);
  const anterior = useRef(destino);
  useEffect(() => {
    if (anterior.current === destino) return;
    anterior.current = destino;
    abrirVentana(null);
    // * «Ver pedido» cambia de pantalla al guardar: su aviso dice qué pasó y se queda.
    if (!visto || visto.destino !== destino) { cerrarConfirmacion(); recordar(null); }
  }, [destino]);

  function abrir(tarea) {
    if (tarea.tipo !== 'ver') { abrirVentana(tarea); return; }
    recordar({ destino: ['ceremonias', '', String(tarea.ceremonia.ceremonia_id), ''].join('|'), ceremonia: String(tarea.ceremonia.ceremonia_id), aviso: tarea.ceremonia.aviso });
    verCeremonia(tarea.ceremonia.ceremonia_id);
  }
  const avisoAlCerrar = () => {
    const total = contarPendientes(identidad.id);
    if (total === 0) return '';
    return `${total === 1 ? 'Hay 1 operación sin confirmar' : `Hay ${total} operaciones sin confirmar`}. Si sales, ${total === 1 ? 'queda guardada' : 'quedan guardadas'} en este navegador sin vencimiento y podrás comprobarlas al volver a ingresar con esta cuenta. En un equipo compartido, compruébalas antes de salir.`;
  };

  const pendientes = tareas?.revisar.length ?? 0;
  const grupos = [{ id: 'inicio', destinos: [{ id: 'inicio', label: 'Inicio', icon: Home, cifra: pendientes, cifraDe: 'por revisar' }] }, ...GRUPOS];
  const activo = !seccion ? 'inicio' : vista && vista !== 'lista' ? seccion + '/' + vista : seccion;
  const elegir = id => { const [destinoNuevo, dentro] = id.split('/'); ir({ seccion: destinoNuevo === 'inicio' ? '' : destinoNuevo, vista: dentro }); };
  const suyo = GRUPOS.find(({ id }) => id === seccion);
  const submenu = suyo && <SelectorVistas modo="vista" etiqueta={'Secciones de ' + suyo.label} className="lg:hidden" actual={activo} alElegir={elegir} opciones={suyo.destinos.map(({ id, label, icon }) => ({ id, nombre: label, icono: icon }))} />;
  const comun = { actorId: identidad.id, titulo, submenu, consulta: tablero, ceremonias, tareas, abrir, verCeremonia };
  const filtros = { q: leer('q'), tipo: leer('tipo'), ubicacion: leer('ubicacion'), pagina: leer('pagina'), de: leer('de'), movimiento };

  return <PanelOperativo grupos={grupos} activo={activo} rol="Taller" codigoRol="inventario" nombre={identidad.nombre} avisoAlCerrar={avisoAlCerrar} alSeleccionar={elegir}>
    <div className="panel-pagina space-y-4">
      <PendientesDeComprobar actorId={identidad.id} />
      <div key={destino} className="aparece grid grid-cols-[minmax(0,1fr)] gap-4">
        {seccion === '' && <Inicio {...comun} nombre={(identidad.nombres || nombreHumano(identidad.nombre, identidad.correo) || '').split(' ')[0]} lista={leer('tarea')} elegir={tarea => actualizar({ tarea })} />}
        {seccion === 'ceremonias' && (ceremonia ? <FichaDeCeremonia {...comun} ceremoniaId={ceremonia} avisoVisto={visto?.ceremonia === ceremonia ? visto.aviso : null} volver={situacion => ir({ seccion, vista: situacion === 'pasada' ? 'pasadas' : '' })} />
          : vista === 'pasadas' ? <Pasadas {...comun} /> : <Proximas {...comun} />)}
        {seccion === 'produccion' && !trabajo && <Produccion {...comun} terminadas={vista === 'terminadas'} />}
        {seccion === 'entregas' && <Entregas {...comun} recibir={vista === 'por-recibir'} />}
        {seccion === 'bodega' && vista === '' && <Guardadas {...comun} buscada={leer('q')} porRecibir={ceremonias?.reduce((suma, una) => suma + una.prendas.reduce((total, prenda) => total + prenda.por_volver, 0), 0) ?? 0}
          irARecibir={() => ir({ seccion: 'entregas', vista: 'por-recibir' })} irALista={() => ir({ seccion, vista: 'lista' })} />}
        {seccion === 'bodega' && vista === 'danadas' && <Danadas {...comun} />}
        {seccion === 'bodega' && vista === 'movimientos' && <Movimientos {...comun} filtros={filtros} actualizar={actualizar} />}
        {seccion === 'bodega' && vista === 'lista' && <ListaDePrendas {...comun} filtros={filtros} actualizar={actualizar} volver={() => ir({ seccion })} />}
      </div>
      <VentanaDeTrabajo actorId={identidad.id} abierta={abierta} ceremonias={ceremonias ?? []} cerrar={() => abrirVentana(null)} abrir={abrirVentana} irABodega={nombre => ir({ seccion: 'bodega', q: nombre })} />
    </div>
  </PanelOperativo>;
}
