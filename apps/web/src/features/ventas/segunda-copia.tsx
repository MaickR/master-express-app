import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CopyPlus } from 'lucide-react';
import { z } from 'zod';
import { enviar, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Boton, CampoTexto, Dialogo, Opciones } from '@/features/institucion/piezas';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

type Linea = { paquete_id: number; nombre_paquete: string };
type Copia = { paquete_id: number; motivo: string; por: string; en: string; usada: boolean };
const respuesta = z.object({ id: z.number().int() }).passthrough();

/** Un paquete no se repite para la misma persona. Administración puede permitir otra copia, con motivo. */
export default function SegundaCopia({ actorId, venta, lineas, copias = [] }: { actorId: number; venta: string; lineas: Linea[]; copias?: Copia[] }) {
  const cliente = useQueryClient();
  const [abierta, abrir] = useState(false);
  const [paquete, elegir] = useState('');
  const [motivo, escribir] = useState('');
  const [falta, marcar] = useState<{ paquete?: string; motivo?: string }>({});
  const envio = useEnvio<unknown>();
  const libres = lineas.filter(linea => linea.paquete_id && !copias.some(copia => copia.paquete_id === linea.paquete_id && !copia.usada));
  const nombre = (id: number) => lineas.find(linea => linea.paquete_id === id)?.nombre_paquete ?? 'Paquete';
  const cerrar = () => { envio.limpiar(); abrir(false); };
  return <div className="space-y-3">
    {copias.length > 0 && <ul className="divide-y divide-border text-sm">{copias.map(copia => <li key={copia.en + copia.paquete_id} className="py-2">
      <strong>Segunda copia de {nombre(copia.paquete_id)}{copia.usada ? ', ya usada' : ', sin usar'}</strong>
      <span className="block text-muted-foreground">{copia.motivo} · Autorizó {copia.por}, {fechaColombiana(copia.en)}</span></li>)}</ul>}
    {libres.length > 0 && <Boton variante="outline" icono={CopyPlus} onClick={() => { elegir(libres.length === 1 ? String(libres[0].paquete_id) : ''); escribir(''); marcar({}); abrir(true); }}>Autorizar segunda copia</Boton>}
    <Dialogo abierto={abierta} cerrar={cerrar} bloqueado={envio.ocupado || envio.incierto} titulo="¿Autorizar una segunda copia?" descripcion="La persona podrá comprar ese paquete una vez más. Queda registrado quién lo autorizó y por qué.">
      <form noValidate className="grid gap-4" onSubmit={evento => {
        evento.preventDefault();
        const faltan = { paquete: paquete ? undefined : 'Elige el paquete.', motivo: motivo.trim().length >= 5 ? undefined : 'Escribe por qué necesita otra copia.' };
        marcar(faltan);
        if (faltan.paquete || faltan.motivo) return;
        void envio.enviar({ paquete_id: Number(paquete), motivo: motivo.trim() }, cuerpo => enviar(`/api/comercial/ventas/${venta}/segunda-copia`, cuerpo, respuesta, ['paquete_id', 'motivo']), () => {
          abrir(false);
          avisar.exito('Segunda copia autorizada', 'Ya la puede comprar en su portal o con su vendedor.');
          void cliente.invalidateQueries({ queryKey: ['comercial', actorId] });
        });
      }}>
        {libres.length > 1 && <Opciones etiqueta="¿De cuál paquete?" valor={paquete} error={falta.paquete} alElegir={valor => { elegir(valor); marcar({}); }}
          opciones={libres.map(linea => ({ valor: String(linea.paquete_id), etiqueta: linea.nombre_paquete }))} />}
        <CampoTexto etiqueta="Motivo" indicacion="Escribe por qué necesita otra copia" maxLength={300} value={motivo} disabled={envio.ocupado || envio.incierto} error={falta.motivo ?? envio.errores.motivo}
          onChange={evento => { escribir(evento.target.value); marcar({}); envio.quitarError('motivo'); }} />
        <AccionesEnvio envio={envio} accion="Autorizar" cancelar={cerrar} />
      </form>
    </Dialogo>
  </div>;
}
