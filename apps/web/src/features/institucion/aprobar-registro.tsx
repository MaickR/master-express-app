import { useState, type FormEvent } from 'react';
import type { DetalleSolicitud, InstitucionComparada, UnionInstitucional } from '@/features/acceso/cliente-sesion';
import { ElegirAlcance } from './admin-instituciones';
import { Aviso, Boton, CampoLista, CampoTexto, Dialogo } from './piezas';
import { nombreTipoInstitucion } from './tipos';

type Campo = 'nombre' | 'tipo' | 'ciudad';
type Decision = { comprobacion: string; union?: UnionInstitucional };

/** Lo guardado junto a lo recibido. Solo se ofrece elegir lo que de verdad es distinto. */
function Comparacion({ solicitud, guardada, elegidos, elegir }: {
  solicitud: DetalleSolicitud; guardada: InstitucionComparada; elegidos: Record<Campo, 'guardado' | 'recibido'>; elegir: (campo: Campo, lado: 'guardado' | 'recibido') => void;
}) {
  const filas: { campo: Campo; titulo: string; guardado: string; recibido: string }[] = [
    { campo: 'nombre', titulo: 'Nombre', guardado: guardada.nombre, recibido: solicitud.razon_social },
    { campo: 'tipo', titulo: 'Tipo', guardado: nombreTipoInstitucion(guardada.tipo), recibido: nombreTipoInstitucion(solicitud.tipo) },
    { campo: 'ciudad', titulo: 'Ciudad', guardado: guardada.ciudad ?? '', recibido: solicitud.ciudad ?? '' },
  ];
  return <div className="grid gap-4">
    {filas.map(fila => fila.guardado === fila.recibido
      ? <p key={fila.campo} className="text-base"><span className="text-muted-foreground">{fila.titulo}: </span><strong>{fila.guardado || '—'}</strong> <span className="text-sm text-muted-foreground">(igual)</span></p>
      : <fieldset key={fila.campo} className="min-w-0">
        <legend className="mb-2 text-base font-semibold">{fila.titulo}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(['guardado', 'recibido'] as const).map(lado => <button key={lado} type="button" aria-pressed={elegidos[fila.campo] === lado} onClick={() => elegir(fila.campo, lado)} className="opcion-tarjeta !p-3">
            <span className="text-sm text-muted-foreground">{lado === 'guardado' ? 'Guardado' : 'Recibido'}</span>
            <span className="text-base font-semibold [overflow-wrap:anywhere]">{fila[lado] || 'Sin dato'}</span>
          </button>)}
        </div>
      </fieldset>)}
  </div>;
}

/** Sin sede en el registro se propone la primera guardada. Una sede escrita y distinta sí puede ser nueva. */
const sedePropuesta = (solicitud: DetalleSolicitud, guardada: InstitucionComparada | null) =>
  solicitud.sede_declarada === false && guardada?.sedes.length ? String(guardada.sedes[0].id) : '';

export default function AprobarRegistro({ solicitud, ocupado, aviso, cerrar, confirmar }: {
  solicitud: DetalleSolicitud; ocupado: boolean; aviso: string; cerrar: () => void; confirmar: (decision: Decision) => void;
}) {
  const misma = solicitud.comparacion?.mismo_nit ?? null;
  const parecidas = solicitud.comparacion?.parecidas ?? [];
  const [elegida, elegirParecida] = useState<InstitucionComparada | null>(null);
  const guardada = misma ?? elegida;
  const [campos, elegirCampos] = useState<Record<Campo, 'guardado' | 'recibido'>>({ nombre: 'guardado', tipo: 'guardado', ciudad: 'guardado' });
  const [sede, elegirSede] = useState(() => sedePropuesta(solicitud, misma));
  const [nivel, cambiarNivel] = useState<'principal' | 'apoyo'>(misma?.tiene_principal ? 'apoyo' : 'principal');
  const [sedes, cambiarSedes] = useState<number[]>(misma?.sedes.length === 1 ? [misma.sedes[0].id] : []);
  const sinSede = solicitud.sede_declarada === false;
  const preguntaSede = sinSede && nivel === 'principal'; // Como Apoyo, las sedes se eligen abajo.
  const [comprobacion, escribir] = useState('');
  const [faltas, marcar] = useState<Record<string, string>>({});

  function unirCon(otra: InstitucionComparada | null) {
    elegirParecida(otra);
    cambiarNivel(otra?.tiene_principal ? 'apoyo' : 'principal');
    cambiarSedes(otra?.sedes.length === 1 ? [otra.sedes[0].id] : []);
    elegirSede(sedePropuesta(solicitud, otra));
  }

  function decidir(evento: FormEvent) {
    evento.preventDefault();
    const vacios: Record<string, string> = {};
    const texto = comprobacion.trim();
    if (texto.length < 12) vacios.comprobacion = 'Escribe cómo lo comprobaste, con al menos 12 letras.';
    if (guardada && nivel === 'apoyo' && !sedes.length) vacios.sedes = 'Elige al menos una sede.';
    marcar(vacios);
    if (Object.keys(vacios).length) return;
    confirmar({ comprobacion: texto, ...(guardada ? { union: { institucion_id: guardada.id, campos, ...(sede && (preguntaSede || !sinSede) ? { sede_id: Number(sede) } : {}), nivel, sedes: nivel === 'apoyo' ? sedes : [] } } : {}) });
  }

  return <Dialogo abierto amplio cerrar={cerrar} bloqueado={ocupado} titulo={guardada ? 'Comparar y unir' : 'Aprobar institución nueva'}
    descripcion={guardada ? 'Elige qué dato queda. La cuenta entra con las graduaciones y los listados que ya existen.' : `${solicitud.razon_social} queda creada y su representante recibe un correo para entrar.`}>
    <form noValidate className="grid gap-5" onSubmit={decidir}>
      {!guardada && parecidas.length > 0 && <section aria-label="Instituciones con nombre parecido" className="grid gap-2 rounded-xl border border-border bg-aviso-suave p-4">
        <p className="text-base font-semibold text-aviso">Ya hay una con un nombre parecido. ¿Es la misma?</p>
        {parecidas.map(otra => <div key={otra.id} className="grid gap-2 rounded-lg bg-card p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <p><strong>{otra.nombre}</strong><br /><span className="text-muted-foreground">{[otra.nit ? 'NIT ' + otra.nit : 'Sin NIT', otra.ciudad].filter(Boolean).join(' · ')}</span></p>
          <Boton variante="outline" onClick={() => unirCon(otra)}>Es esta: unir</Boton>
        </div>)}
      </section>}
      {guardada && <>
        <Aviso tono="info">{misma ? 'Ya existe con este NIT' : 'Unirás la solicitud con ' + guardada.nombre}. Tiene {guardada.graduaciones === 1 ? '1 graduación' : `${guardada.graduaciones} graduaciones`} y {guardada.sedes.length === 1 ? '1 sede' : `${guardada.sedes.length} sedes`}.</Aviso>
        <Comparacion solicitud={solicitud} guardada={guardada} elegidos={campos} elegir={(campo, lado) => elegirCampos(previo => ({ ...previo, [campo]: lado }))} />
        {preguntaSede && guardada.sedes.length > 0 && <CampoLista etiqueta="No escribió la sede. ¿En cuál queda?" value={sede} onChange={evento => elegirSede(evento.target.value)}>
          {guardada.sedes.map(lugar => <option key={lugar.id} value={lugar.id}>{lugar.nombre}</option>)}
        </CampoLista>}
        {!sinSede && !guardada.sedes.some(lugar => lugar.nombre.toLocaleLowerCase('es-CO') === solicitud.sede.toLocaleLowerCase('es-CO')) && <CampoLista etiqueta={`Escribió la sede «${solicitud.sede}»`} value={sede} onChange={evento => elegirSede(evento.target.value)}>
          <option value="">Es nueva: agregarla</option>
          {guardada.sedes.map(lugar => <option key={lugar.id} value={lugar.id}>Es la misma que «{lugar.nombre}»</option>)}
        </CampoLista>}
        <ElegirAlcance sedes={guardada.sedes} nivel={nivel} elegidas={sedes} cambiarNivel={cambiarNivel} cambiarSedes={cambiarSedes} error={faltas.sedes} />
        {!misma && <Boton variante="ghost" onClick={() => unirCon(null)}>No es la misma: crear una nueva</Boton>}
      </>}
      <CampoTexto etiqueta="¿Cómo comprobaste que trabaja ahí?" ejemplo="llamé al teléfono publicado por el colegio" maxLength={500} value={comprobacion} disabled={ocupado}
        onChange={evento => { escribir(evento.target.value); marcar(({ comprobacion: _, ...resto }) => resto); }} error={faltas.comprobacion}
        ayuda="No sirve el teléfono que vino en la solicitud." />
      {aviso && <Aviso>{aviso}</Aviso>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Boton variante="outline" disabled={ocupado} onClick={cerrar}>Cancelar</Boton>
        <Boton type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : guardada ? 'Unir y dar acceso' : 'Aprobar y dar acceso'}</Boton>
      </div>
    </form>
  </Dialogo>;
}
