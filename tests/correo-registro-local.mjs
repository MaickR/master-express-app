import { createServer as http } from 'node:http';
import { createServer as smtp } from 'node:net';
import { esFicticio } from '../scripts/correo-de-pruebas.mjs';

const mensajes = [];
const smtpPuerto = Number(process.env.ME_QA_SMTP_PUERTO || 2526);
const webPuerto = Number(process.env.ME_QA_CORREO_PUERTO || 8026);
const direccion = '127.0.0.1';

const decodificar = texto => Buffer.from(
  texto.replace(/=\r\n/g, '').replace(/=([a-f0-9]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1',
).toString('utf8');
const entidades = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#039;': "'" };

function leerMensaje(cuerpo) {
  const cabecera = cuerpo.match(/^Subject: ([^\r\n]*(?:\r\n[ \t][^\r\n]*)*)/m)?.[1] ?? '';
  const asunto = cabecera.replace(/\?=\r\n[ \t]+=\?/g, '?==?').replace(/\r\n[ \t]+/g, ' ')
    .replace(/=\?utf-8\?Q\?(.*?)\?=/gi, (_, parte) => decodificar(parte.replaceAll('_', ' ')));
  const parte = cuerpo.match(/^Content-Type: text\/plain[^\r\n]*\r\n[\s\S]*?\r\n\r\n([\s\S]*?)\r\n--/m)?.[1] ?? cuerpo;
  const texto = decodificar(parte).replace(/&(?:amp|lt|gt|quot|#039);/g, entidad => entidades[entidad]);
  const enlace = ruta => texto.match(new RegExp(`http://127\\.0\\.0\\.1:\\d+/${ruta}[^\\s<>"]*`, 'i'))?.[0];
  return {
    asunto, motivo: texto.match(/^Motivo:\r?\n([^\r\n]+)/m)?.[1], codigo: texto.match(/es\s+([0-9]{6})\./)?.[1],
    enlace: enlace('restablecer-contrasena#'), activacion: enlace('activar-institucion#'), seguimiento: enlace('estado-solicitud#'),
  };
}

const correo = smtp(socket => {
  socket.setEncoding('utf8');
  socket.setTimeout(180000, () => socket.end('421 conexión inactiva\r\n'));
  socket.on('error', () => socket.destroy());
  let pendiente = '', cuerpo = null, destinatario = '';
  socket.write('220 localhost QA\r\n');
  socket.on('data', fragmento => {
    pendiente += fragmento;
    while (pendiente.includes('\r\n')) {
      const corte = pendiente.indexOf('\r\n');
      const linea = pendiente.slice(0, corte);
      pendiente = pendiente.slice(corte + 2);
      if (cuerpo !== null) {
        if (linea === '.') {
          if (destinatario) {
            mensajes.unshift({ destinatario, ...leerMensaje(cuerpo) });
            mensajes.splice(100);
          }
          cuerpo = null;
          destinatario = '';
          socket.write('250 recibido\r\n');
        } else {
          // SMTP duplica el punto con que empieza una línea: sin quitarlo, un enlace partido ahí se pierde.
          cuerpo += (linea.startsWith('.') ? linea.slice(1) : linea) + '\r\n';
        }
      } else if (/^RCPT TO:/i.test(linea)) {
        const pedido = linea.match(/^RCPT TO:<([a-z0-9._%+-]+@[a-z0-9.-]+)>/i)?.[1] ?? '';
        destinatario = esFicticio(pedido) ? pedido : '';
        socket.write(destinatario ? '250 aceptado\r\n' : '550 solo destinatarios ficticios\r\n');
      } else if (linea === 'DATA') {
        cuerpo = '';
        socket.write('354 enviar datos\r\n');
      } else if (linea === 'QUIT') {
        socket.end('221 listo\r\n');
      } else {
        socket.write('250 OK\r\n');
      }
    }
    if (pendiente.length + (cuerpo?.length || 0) > 100000) socket.destroy();
  });
});

/** Un clic en un enlace de otra página abre la bandeja. Leer sus datos o incrustarla desde otro sitio sigue cerrado. */
const abreLaPagina = req => req.url === '/' && req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document';
const escapar = valor => valor.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const bandeja = http((req, res) => {
  const host = direccion + ':' + webPuerto;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method !== 'GET' || req.headers.host !== host
    || (req.headers.origin && req.headers.origin !== 'http://' + host)
    || (req.headers['sec-fetch-site'] === 'cross-site' && !abreLaPagina(req))) {
    res.writeHead(403).end();
    return;
  }
  if (req.url === '/mensajes' && req.headers.accept === 'application/json') {
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(mensajes));
    return;
  }
  if (req.url !== '/') {
    res.writeHead(404).end();
    return;
  }
  const boton = (direccionDelEnlace, texto) => ' · <a href="' + escapar(direccionDelEnlace) + '" rel="noreferrer">' + texto + '</a>';
  const lista = mensajes.map(({ destinatario, codigo, enlace, activacion, seguimiento, asunto, motivo }) => '<li><strong>'
    + escapar(destinatario) + '</strong> · ' + escapar(asunto || 'Mensaje de prueba')
    + (codigo ? ' · Código <code>' + escapar(codigo) + '</code>' : '')
    + (activacion ? boton(activacion, 'Activar cuenta') : '')
    + (seguimiento ? boton(seguimiento, 'Ver la solicitud') : '')
    + (enlace ? boton(enlace, 'Restablecer contraseña') : '')
    + (motivo ? '<p>Motivo: ' + escapar(motivo) + '</p>' : '') + '</li>').join('');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(
    '<!doctype html><html lang="es"><meta charset="utf-8"><meta http-equiv="refresh" content="5"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>Correo de pruebas MasterExpress</title><h1>Correo de pruebas MasterExpress</h1>'
    + '<p>Aquí llegan los correos de las cuentas de este equipo. Se conservan en memoria y la lista se renueva sola.</p>'
    + (lista ? '<ul>' + lista + '</ul>' : '<p>Todavía no hay mensajes.</p>'),
  );
});

correo.listen(smtpPuerto, direccion);
bandeja.listen(webPuerto, direccion, () => process.stdout.write('Bandeja local en http://' + direccion + ':' + webPuerto + '/\n'));
