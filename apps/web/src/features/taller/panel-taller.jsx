import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Boxes, CalendarDays, Factory, Home, ScrollText, Shirt } from 'lucide-react';
import PanelOperativo from '@/shared/components/PanelOperativo';
import { Agenda, FichaCeremonia } from './ceremonias-taller';
import { useTaller } from './cliente-taller';
import { cerrarConfirmacion, contarPendientes, PendientesDeComprobar, useConfirmacionesDe } from './escritura-taller';
import { HacerPrenda } from './hacer-taller';
import { HoyTaller } from './hoy-taller';
import { BodegaTaller } from './inventario-taller';
import { ColaProduccion } from './produccion-taller';

const grupos = [
  { id: 'hoy', destinos: [{ id: 'panel', label: 'Hoy', icon: Home }] },
  { id: 'trabajo', destinos: [{ id: 'ceremonias', label: 'Ceremonias', icon: CalendarDays }] },
  { id: 'produccion', destinos: [{ id: 'produccion', label: 'Producción', icon: Factory }] },
  { id: 'bodega', label: 'Bodega', icon: Boxes, destinos: [
    { id: 'inventario', label: 'Existencias', icon: Boxes },
    { id: 'inventario/historial', label: 'Historial', icon: ScrollText },
    { id: 'inventario/prendas', label: 'Prendas', icon: Shirt },
  ] },
];

// * Enlaces guardados antes de que Inventario se llamara Bodega.
const vistasAnteriores = { movimientos: 'historial', ubicaciones: 'existencias', articulos: 'prendas' };

// * Los filtros de la agenda se conservan al ir a otra sección y volver.
const filtrosAgenda = ['fecha', 'institucion', 'sede', 'programacion'];

function conValores(parametros, valores) {
  for (const [clave, valor] of Object.entries(valores)) {
    if (valor === undefined || valor === null || valor === '') parametros.delete(clave);
    else parametros.set(clave, String(valor));
  }
  return parametros;
}

export default function PanelTaller({ identidad }) {
  const [parametros, fijarParametros] = useSearchParams();
  const titulo = useRef(null);
  const leer = clave => parametros.get(clave) ?? '';
  const catalogoAnterior = leer('seccion') === 'produccion' && leer('vista') === 'articulos';
  const pedida = catalogoAnterior ? 'inventario' : leer('seccion');
  const seccion = ['ceremonias', 'produccion', 'inventario'].includes(pedida) ? pedida : 'panel';
  const ceremonia = leer('ceremonia');
  const trabajo = leer('trabajo');
  const vista = seccion === 'inventario' ? vistasAnteriores[leer('vista')] ?? leer('vista') : leer('vista');
  const disponible = identidad.roles.includes('inventario') && !identidad.cambio_clave_pendiente;
  // * Lo último abierto en cada lista, para volver al mismo punto.
  const origen = useRef({});
  useConfirmacionesDe(identidad.id);

  /** Cambia algo de la pantalla actual y conserva lo demás. */
  const actualizar = cambios => fijarParametros(conValores(new URLSearchParams(parametros), cambios));
  /** Va a otra pantalla: no arrastra lo que se estaba mirando ni un formulario abierto por dirección. */
  const ir = destino => fijarParametros(conValores(new URLSearchParams(filtrosAgenda.filter(leer).map(clave => [clave, leer(clave)])), destino));

  // * Un filtro o una cifra no es otra pantalla: el foco se queda en lo que se tocó.
  const pantalla = seccion === 'inventario' ? vista : '';
  const destinoActual = [seccion, ceremonia, trabajo, pantalla, leer('articulo'), leer('movimiento'), leer('de')].join('|');
  useEffect(() => {
    titulo.current?.focus();
    cerrarConfirmacion();
  }, [destinoActual]);

  const avisoAlCerrar = () => {
    const total = contarPendientes(identidad.id);
    if (total === 0) return '';
    return `${total === 1 ? 'Hay 1 operación sin confirmar' : `Hay ${total} operaciones sin confirmar`}. Si sales, ${total === 1 ? 'queda guardada' : 'quedan guardadas'} en este navegador sin vencimiento y podrás comprobarlas al volver a ingresar con esta cuenta. En un equipo compartido, compruébalas antes de salir.`;
  };

  const panel = useTaller(identidad.id, 'panel', {}, disponible && seccion === 'panel');
  const agenda = useTaller(identidad.id, 'ceremonias', {
    q: leer('q'), institucion_id: leer('institucion'), sede_id: leer('sede'),
    fecha: leer('fecha'), programacion: leer('programacion') || 'vigente', page: leer('pagina') || '1',
  }, disponible && seccion === 'ceremonias' && !ceremonia);
  const detalle = useTaller(identidad.id, 'ceremonias/' + ceremonia, {}, disponible && seccion === 'ceremonias' && Boolean(ceremonia));

  const abrirArticulo = (articulo, ubicacion = '') => ir({ seccion: 'inventario', articulo, ubicacion });
  const abrirTrabajoDeCeremonia = id => { origen.current.trabajo = id; ir({ seccion: 'produccion', trabajo: id, desde: 'ceremonia' }); };
  function volverDeHacer(abierto) {
    const desde = leer('desde');
    if (desde === 'hoy') return ir({ cifra: leer('cifra') });
    if (desde === 'ceremonia' && abierto) return ir({ seccion: 'ceremonias', ceremonia: abierto.ceremonia_id });
    return actualizar({ trabajo: '', paso: '', desde: '', cifra: '' });
  }

  return <PanelOperativo grupos={grupos} activo={seccion === 'inventario' && ['historial', 'prendas'].includes(vista) ? 'inventario/' + vista : seccion} rol="Taller" codigoRol="inventario" nombre={identidad.nombre} avisoAlCerrar={avisoAlCerrar}
    alSeleccionar={id => { origen.current = {}; const [destino, dentro] = id.split('/'); ir({ seccion: destino === 'panel' ? '' : destino, vista: dentro }); }}>
    <div className="panel-pagina space-y-4">
      <PendientesDeComprobar actorId={identidad.id} />
      <div key={destinoActual} className="aparece space-y-4">
        {seccion === 'panel' && <HoyTaller identidad={identidad} consulta={panel} titulo={titulo} cifra={leer('cifra')} ir={ir} actualizar={actualizar} />}
        {seccion === 'inventario' && <BodegaTaller actorId={identidad.id} titulo={titulo} actualizar={cambios => actualizar({ seccion, vista: vista === 'existencias' ? '' : vista, recibir: '', ...cambios })} filtros={{
          vista, ubicacion: leer('ubicacion'), articulo: leer('articulo'), movimiento: leer('movimiento'),
          q: leer('q'), tipo: leer('tipo'), pagina: leer('pagina'), de: leer('de'), recibir: leer('recibir'),
        }} />}
        {seccion === 'ceremonias' && !ceremonia && <Agenda consulta={agenda} titulo={titulo} actualizar={actualizar} volvioDe={origen.current.ceremonia}
          filtros={{ q: leer('q'), fecha: leer('fecha'), institucion: leer('institucion'), sede: leer('sede'), programacion: leer('programacion') }}
          alAbrir={id => { origen.current = { ceremonia: id }; actualizar({ ceremonia: id }); }} />}
        {seccion === 'ceremonias' && ceremonia && <FichaCeremonia detalle={detalle} titulo={titulo} actorId={identidad.id} ceremoniaId={ceremonia} volvioDe={origen.current.trabajo}
          filtros={{ parte: leer('parte'), cifra: leer('cifra'), buscar: leer('buscar'), paginaPersonas: leer('paginaPersonas'), inscrito: leer('inscrito'), abrir: leer('abrir'), paso: leer('paso') }}
          actualizar={actualizar} alAbrirTrabajo={abrirTrabajoDeCeremonia}
          alVolver={() => { origen.current.trabajo = undefined; actualizar({ ceremonia: '', inscrito: '', buscar: '', paginaPersonas: '', parte: '', cifra: '', abrir: '', paso: '' }); }} />}
        {seccion === 'produccion' && !trabajo && <ColaProduccion actorId={identidad.id} titulo={titulo} alVerPrendas={() => ir({ seccion: 'inventario', vista: 'prendas' })}
          filtros={{ q: leer('q'), vista, page: leer('pagina') || '1' }}
          volvioDe={origen.current.trabajo} alAbrir={id => { origen.current.trabajo = id; actualizar({ trabajo: id }); }} alFiltrar={actualizar} alPaginar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
        {seccion === 'produccion' && trabajo && <HacerPrenda actorId={identidad.id} trabajoId={trabajo} desde={leer('desde')} paso={leer('paso')} titulo={titulo} alVolver={volverDeHacer}
          alAbrirPrenda={(abierto, editar) => ir({ seccion: 'ceremonias', ceremonia: abierto.ceremonia_id, abrir: editar ? abierto.id : '' })}
          alEntregar={abierto => { origen.current.trabajo = undefined; ir({ seccion: 'ceremonias', ceremonia: abierto.ceremonia_id, parte: 'prendas', abrir: abierto.id }); }} alAbrirArticulo={abrirArticulo} />}
      </div>
    </div>
  </PanelOperativo>;
}
