import { useRef, useState, type FormEvent } from 'react';
import { enviar, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Campo, CampoCelular, CampoLista, CampoTexto, Opciones } from '@/features/institucion/piezas';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { avisar } from '@/shared/utils/avisar';
import { FALTA_CELULAR, celularCompleto } from '@/shared/utils/numeros-escritos';
import { cuantasImpresas, type CompraConFotos } from './fotos-contrato';
import { Volver, type Portal } from './portal-comun';
import { recibido } from './portal-contrato';

const DEPARTAMENTOS = ['Amazonas', 'Antioquia', 'Arauca', 'Atlántico', 'Bogotá, D. C.', 'Bolívar', 'Boyacá', 'Caldas', 'Caquetá', 'Casanare', 'Cauca', 'Cesar', 'Chocó', 'Córdoba', 'Cundinamarca', 'Guainía', 'Guaviare', 'Huila', 'La Guajira',
  'Magdalena', 'Meta', 'Nariño', 'Norte de Santander', 'Putumayo', 'Quindío', 'Risaralda', 'San Andrés y Providencia', 'Santander', 'Sucre', 'Tolima', 'Valle del Cauca', 'Vaupés', 'Vichada'];
const campos = ['departamento', 'ciudad', 'direccion', 'barrio', 'indicaciones', 'recibe', 'celular'] as const;
type Datos = Record<typeof campos[number], string>;
const FALTA: Partial<Datos> = { departamento: 'Elige el departamento.', ciudad: 'Escribe la ciudad o el municipio.', direccion: 'Escribe la dirección.', barrio: 'Escribe el barrio.', recibe: 'Escribe quién recibe.' };

/** Elegir cómo se reciben las fotos impresas. Se puede corregir hasta que salga el envío. */
export function PedirEnvio({ portal, compra }: { portal: Portal; compra: CompraConFotos }) {
  const antes = compra.envio;
  const [modo, elegir] = useState<'direccion' | 'recoge' | ''>(antes?.modo ?? '');
  const [datos, escribir] = useState<Datos>(() => Object.fromEntries(campos.map(campo => [campo, antes?.[campo] ?? (campo === 'celular' ? portal.inicio.cuenta.celular ?? '' : '')])) as Datos);
  const [errores, marcar] = useState<Partial<Datos> & { modo?: string }>({});
  const formulario = useRef<HTMLFormElement>(null);
  const envio = useEnvio<unknown>();
  const volver = () => portal.ir({ seccion: 'fotos' });
  const cambiar = (campo: keyof Datos) => (valor: string) => { escribir(actual => ({ ...actual, [campo]: valor })); marcar(({ [campo]: _, ...resto }) => resto); envio.quitarError(campo); };
  const de = (campo: keyof Datos) => ({ value: datos[campo], error: errores[campo] ?? envio.errores[campo] });

  function guardar(evento: FormEvent) {
    evento.preventDefault();
    const faltan: typeof errores = modo === '' ? { modo: 'Elige una opción.' } : modo === 'recoge' ? {}
      : { ...Object.fromEntries(campos.filter(campo => FALTA[campo] && !datos[campo].trim()).map(campo => [campo, FALTA[campo]])), ...(celularCompleto(datos.celular) ? {} : { celular: FALTA_CELULAR }) };
    marcar(faltan);
    if (Object.keys(faltan).length > 0) {
      requestAnimationFrame(() => formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"], [aria-pressed]')?.focus());
      return;
    }
    envio.enviar({ modo, revision: antes?.revision ?? 0, ...(modo === 'direccion' ? datos : {}) }, cuerpo => enviar(`/api/mi-graduacion/compras/${compra.venta_id}/envio`, cuerpo, recibido, campos), () => {
      if (modo === 'recoge') avisar.exito('Guardado: las recoges tú.', 'Puedes cambiarlo mientras las preparamos.');
      else avisar.exito('Dirección guardada.', 'Puedes corregirla hasta que salga el envío.');
      portal.refrescar();
      volver();
    });
  }
  return <>
    <Volver alVolver={volver}>Mis fotos</Volver>
    <EncabezadoOperativo nivel={1} titulo="¿Cómo recibes tus fotos impresas?" referencia={portal.titulo} descripcion={`${cuantasImpresas(compra.impresas)}. Puedes corregir los datos hasta que salga el envío.`} />
    <form ref={formulario} noValidate onSubmit={guardar} className="grid max-w-3xl gap-5 rounded-xl border border-border bg-card p-4 sm:p-5">
      <Opciones etiqueta="Elige una opción" valor={modo} error={errores.modo} alElegir={valor => { elegir(valor); marcar({}); }} opciones={[{ valor: 'direccion', etiqueta: 'Enviar a mi dirección' }, { valor: 'recoge', etiqueta: 'Las recojo' }]} />
      {modo === 'direccion' && <div className="grid gap-4 sm:grid-cols-2">
        <CampoLista etiqueta="Departamento" {...de('departamento')} onChange={evento => cambiar('departamento')(evento.target.value)}><option value="">Elige el departamento</option>{DEPARTAMENTOS.map(uno => <option key={uno}>{uno}</option>)}</CampoLista>
        <Campo etiqueta="Ciudad o municipio" indicacion="Escribe la ciudad" maxLength={120} autoComplete="address-level2" {...de('ciudad')} onChange={evento => cambiar('ciudad')(evento.target.value)} />
        <Campo etiqueta="Dirección" indicacion="Escribe calle, número y apartamento" maxLength={200} autoComplete="street-address" {...de('direccion')} onChange={evento => cambiar('direccion')(evento.target.value)} />
        <Campo etiqueta="Barrio" indicacion="Escribe el barrio" maxLength={120} {...de('barrio')} onChange={evento => cambiar('barrio')(evento.target.value)} />
        <CampoTexto className="sm:col-span-2" opcional etiqueta="Indicaciones" indicacion="Escribe cómo llegar o con quién dejarlo" maxLength={300} rows={2} {...de('indicaciones')} onChange={evento => cambiar('indicaciones')(evento.target.value)} />
        <Campo etiqueta="Quién recibe" indicacion="Escribe el nombre completo" maxLength={150} autoComplete="name" {...de('recibe')} onChange={evento => cambiar('recibe')(evento.target.value)} />
        <CampoCelular etiqueta="Celular de quien recibe" {...de('celular')} alCambiar={cambiar('celular')} />
      </div>}
      {modo === 'recoge' && <p className="text-base">Las recoges en Master Express. Si no sabes cuándo o dónde, pregúntanos en Ayuda.</p>}
      <AccionesEnvio envio={envio} accion="Guardar" cancelar={volver} />
    </form>
  </>;
}
