import { useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { BotonWhatsApp } from '@/shared/components/boton-whatsapp';
import { Aviso } from '@/shared/components/aviso';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';

/** Tres estados, con las mismas palabras en Vendedor y Finanzas. */
export function EstadoRecibo({ recibo }) {
  if (recibo.confirmado_en) return <EstadoOperativo tono="exito">Confirmado</EstadoOperativo>;
  return recibo.novedad ? <EstadoOperativo tono="error">Por corregir</EstadoOperativo> : <EstadoOperativo tono="aviso">Por confirmar</EstadoOperativo>;
}

const primerNombre = nombre => (nombre ?? '').trim().split(/\s+/u)[0] ?? '';
// Un pago avisado en el portal no tiene talonario: su «serie» es la forma de pago.
const serieLegible = serie => serie?.startsWith('PORTAL-') ? serie.slice(7, 8) + serie.slice(8).toLowerCase() : serie;
export const numeroRecibo = recibo => [serieLegible(recibo.serie), recibo.referencia_fisica].filter(Boolean).join(' ');

export function textoRecibo(recibo) {
  return [`Hola${recibo.nombre ? ' ' + primerNombre(recibo.nombre) : ''}. Te escribimos de Master Express.`,
    `Recibimos tu pago de ${formatoCOP(recibo.importe_cop)} (${recibo.medio}).`,
    `Recibo ${numeroRecibo(recibo)}, ${fechaColombiana(String(recibo.created_at).slice(0, 10))}.`,
    recibo.folio ? `Compra ${recibo.folio}.` : ''].filter(Boolean).join('\n');
}

export function filasRecibo(recibo) {
  return [
    ['Graduando', recibo.nombre ?? 'Sin nombre'],
    ['Ceremonia', recibo.ceremonia],
    ['Compra', recibo.folio],
    ['Forma de pago', recibo.medio],
    ['Fecha', fechaColombiana(recibo.created_at)],
    ['Estado', recibo.confirmado_en ? 'Confirmado por Finanzas' : 'Finanzas lo está comprobando'],
    recibo.partes > 1 ? ['Recibo compartido', recibo.recibo_total_cop ? `Es de ${recibo.partes} compras por ${formatoCOP(recibo.recibo_total_cop)} en total` : `Parte ${recibo.parte} de ${recibo.partes}`] : null,
  ].filter(fila => fila?.[1]);
}

/** Dibuja el recibo como imagen: se puede enviar por WhatsApp y abre en cualquier teléfono. */
async function imagenRecibo(recibo) {
  const filas = filasRecibo(recibo);
  const ancho = 1080;
  const margen = 80;
  const lienzo = document.createElement('canvas');
  const dibujo = lienzo.getContext('2d');
  const partir = (texto, fuente, maximo) => {
    dibujo.font = fuente;
    const lineas = [''];
    for (const palabra of String(texto).split(' ')) {
      const junta = (lineas.at(-1) + ' ' + palabra).trim();
      if (lineas.at(-1) && dibujo.measureText(junta).width > maximo) lineas.push(palabra);
      else lineas[lineas.length - 1] = junta;
    }
    return lineas;
  };
  const normal = '600 36px system-ui, sans-serif';
  const datos = filas.map(([nombre, valor]) => [nombre, partir(valor, normal, ancho - margen * 2)]);
  lienzo.width = ancho;
  lienzo.height = 520 + datos.reduce((alto, [, lineas]) => alto + 62 + lineas.length * 46, 0) + 60;
  dibujo.fillStyle = '#ffffff';
  dibujo.fillRect(0, 0, ancho, lienzo.height);
  dibujo.fillStyle = '#b48338';
  dibujo.fillRect(0, 0, ancho, 20);
  dibujo.fillStyle = '#1b1e23';
  dibujo.font = '700 44px system-ui, sans-serif';
  dibujo.fillText('Master Express', margen, 120);
  dibujo.font = '400 34px system-ui, sans-serif';
  dibujo.fillStyle = '#5b5f66';
  dibujo.fillText('Recibo ' + numeroRecibo(recibo), margen, 176);
  dibujo.fillText('Valor recibido', margen, 280);
  dibujo.fillStyle = '#1b1e23';
  dibujo.font = '800 92px system-ui, sans-serif';
  dibujo.fillText(formatoCOP(recibo.importe_cop), margen, 376);
  dibujo.fillStyle = '#e4ddd0';
  dibujo.fillRect(margen, 430, ancho - margen * 2, 2);
  let y = 500;
  for (const [nombre, lineas] of datos) {
    dibujo.fillStyle = '#5b5f66';
    dibujo.font = '400 30px system-ui, sans-serif';
    dibujo.fillText(nombre, margen, y);
    dibujo.fillStyle = '#1b1e23';
    dibujo.font = normal;
    for (const linea of lineas) { y += 46; dibujo.fillText(linea, margen, y); }
    y += 62;
  }
  return new Promise((resolver, rechazar) => lienzo.toBlob(archivo => archivo ? resolver(archivo) : rechazar(new Error('Sin imagen')), 'image/png'));
}

async function guardarImagen(recibo) {
  try {
    const direccion = URL.createObjectURL(await imagenRecibo(recibo));
    const enlace = document.createElement('a');
    enlace.href = direccion;
    enlace.download = 'recibo-' + numeroRecibo(recibo).replace(/[^\p{L}\p{N}]+/gu, '-') + '.png';
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(direccion), 10000);
    avisar.exito('El recibo se guardó como imagen', 'Búscalo en tus descargas para enviarlo.');
  } catch {
    avisar.peligro('No pudimos crear la imagen', 'Vuelve a intentar o envía el mensaje por WhatsApp.');
  }
}

export function VerRecibo({ recibo, variante = 'outline' }) {
  const [abierto, abrir] = useState(false);
  return <>
    <Button type="button" variant={variante} aria-haspopup="dialog" aria-label={'Ver recibo ' + numeroRecibo(recibo)} onClick={() => abrir(true)}><Eye aria-hidden="true" />Ver recibo</Button>
    <Dialog open={abierto} onOpenChange={abrir}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-lg p-4 sm:p-6">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="[overflow-wrap:anywhere]">Recibo {numeroRecibo(recibo)}</DialogTitle>
          <DialogDescription>Lo que se recibió y para qué compra es.</DialogDescription>
        </DialogHeader>
        <p className="font-heading text-3xl font-bold tabular-nums [overflow-wrap:anywhere]">{formatoCOP(recibo.importe_cop)}</p>
        {recibo.novedad && !recibo.confirmado_en && <Aviso tono="error">Finanzas dice: {recibo.novedad}</Aviso>}
        <dl className="grid gap-3 text-sm sm:grid-cols-2">{filasRecibo(recibo).map(([nombre, valor]) => <div key={nombre} className="min-w-0">
          <dt className="text-muted-foreground">{nombre}</dt><dd className="font-semibold [overflow-wrap:anywhere]">{valor}</dd></div>)}</dl>
        <div className="acciones">
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void guardarImagen(recibo)}><Download aria-hidden="true" />Guardar imagen</Button>
          <BotonWhatsApp celular={recibo.celular} nombre={recibo.nombre} texto={textoRecibo(recibo)} etiqueta="Enviar por WhatsApp" variante="default" />
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
