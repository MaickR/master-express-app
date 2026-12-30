// Correo real para probar en este equipo. La clave de Resend queda cifrada por Windows para este usuario,
// en %LOCALAPPDATA%\MasterExpress-Pruebas, fuera del repositorio. Nunca se imprime ni se escribe en un .env.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import tls from 'node:tls';

const DOMINIO = 'notificaciones.masterexpress.com.co';
export const ALIAS = { admin: 'los avisos al Administrador', institucion: 'registrar una institución', rechazo: 'probar un registro no aprobado', graduando: 'crear la cuenta de un graduando', colaborador: 'crear una cuenta interna' };
export const MAXIMO_ADICIONALES = 5;
/** Copia de CorreoFicticio::DOMINIOS para el buzón del equipo, que no pasa por Laravel. Estos correos nunca salen. */
export const DOMINIOS_FICTICIOS = ['example.invalid', 'equipo.masterexpress.com.co', 'personas.masterexpress.com.co'];
const ARCHIVO = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'MasterExpress-Pruebas', 'correo.json') : '';

export const correoValido = correo => /^[a-z0-9._-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(correo) && !/\.(?:invalid|test|example|localhost)$/i.test(correo) && !esFicticio(correo);
export const esFicticio = correo => DOMINIOS_FICTICIOS.includes(correo.slice(correo.lastIndexOf('@') + 1).toLowerCase());
export const claveValida = clave => /^re_[A-Za-z0-9_]{16,120}$/.test(clave);
/** Un correo adicional se escribe completo: puede llevar «+», y no gana alias propios. */
export const adicionalValido = correo => correoValido(correo.replace(/\+[a-z0-9._-]+(?=@)/i, ''));
export const conAlias = (correo, alias) => correo.toLowerCase().replace('@', `+${alias}@`);

/** Lo que Laravel necesita. Los correos ficticios siguen llegando al buzón del equipo. */
export function variables({ correo, clave, adicionales = [] }) {
  return {
    MAIL_MAILER: 'pruebas', MAIL_FROM_ADDRESS: `no-reply@${DOMINIO}`, RESEND_API_KEY: clave,
    ME_CORREO_DOMINIO_VERIFICADO: DOMINIO, ME_CORREO_REAL_LOCAL: 'true', ME_CORREO_URL_SPA_LOCAL: 'http://127.0.0.1:5173',
    ME_CORREO_DESTINATARIOS: [correo.toLowerCase(), ...Object.keys(ALIAS).map(alias => conAlias(correo, alias)),
      ...adicionales.filter(adicionalValido).slice(0, MAXIMO_ADICIONALES).map(otro => otro.toLowerCase())].join(','),
    ME_CORREO_AVISOS_ADMIN: conAlias(correo, 'admin'),
  };
}

/** undefined: nunca se preguntó. Sin «correo»: la persona prefirió seguir solo con el buzón del equipo. */
export function guardado(archivo = ARCHIVO) {
  return existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')) : undefined;
}

export async function variablesGuardadas(archivo = ARCHIVO) {
  const datos = guardado(archivo);
  return datos?.correo ? variables({ ...datos, clave: await dpapi('Unprotect', datos.clave) }) : undefined;
}

/** Cambiar el correo o la clave conserva los adicionales. Quitar el correo real los quita también. */
export async function guardar({ correo, clave } = {}, archivo = ARCHIVO) {
  const adicionales = guardado(archivo)?.adicionales ?? [];
  escribir(correo ? { correo, clave: await dpapi('Protect', clave), ...(adicionales.length ? { adicionales } : {}) } : {}, archivo);
}

/** La clave cifrada pasa tal cual: para cambiar estos correos no hace falta volver a escribirla. */
export function guardarAdicionales(adicionales, archivo = ARCHIVO) {
  const { adicionales: _, ...datos } = guardado(archivo) ?? {};
  if (!datos.correo) throw new Error('primero escribe tu correo de pruebas.');
  escribir({ ...datos, ...(adicionales.length ? { adicionales } : {}) }, archivo);
}

function escribir(datos, archivo) {
  writeFileSync(`${archivo}.nuevo`, JSON.stringify(datos));
  renameSync(`${archivo}.nuevo`, archivo);
}

/** Separa lo escrito por comas o espacios. Devuelve los correos, o por qué no sirven. */
export function leerAdicionales(texto, principal) {
  const propios = [principal, ...Object.keys(ALIAS).map(alias => conAlias(principal, alias))].map(correo => correo.toLowerCase());
  const correos = [...new Set(texto.toLowerCase().split(/[\s,;]+/).filter(Boolean))].filter(correo => !propios.includes(correo));
  const malo = correos.find(correo => !adicionalValido(correo));
  if (malo) return { error: `«${malo}» no es un correo que sirva para la prueba.` };
  return correos.length > MAXIMO_ADICIONALES ? { error: `Son ${correos.length} correos y caben ${MAXIMO_ADICIONALES}.` } : { correos };
}

/** El PHP de Windows no trae certificados raíz y sin ellos no puede comprobar a Resend: se usan los de Node y los del equipo. */
export function argumentosPhp(archivo = join(ARCHIVO, '..', 'certificados.pem')) {
  const raices = new Set([...tls.rootCertificates, ...(tls.getCACertificates?.('system') ?? [])]);
  writeFileSync(archivo, [...raices, ''].join('\n'));
  return ['-d', `curl.cainfo=${archivo}`];
}

/** Pregunta el correo, la clave y los correos adicionales. Devuelve si quedó activo el correo real. */
export async function preguntar() {
  const activo = await preguntarPrincipal();
  if (activo) await preguntarAdicionales();
  return activo;
}

async function preguntarAdicionales() {
  const { correo, adicionales = [] } = guardado();
  console.log(`\nOTROS CORREOS QUE TAMBIÉN RECIBEN (hasta ${MAXIMO_ADICIONALES})`);
  console.log(adicionales.length ? `Hoy: ${adicionales.join(', ')}.` : 'Hoy no hay ninguno. Sirve para que otra persona reciba en su propio correo.');
  console.log(`Escribe la lista completa, separada por comas. Solo Enter deja todo igual.${adicionales.length ? ' Escribe QUITAR para borrarlos.' : ''}`);
  for (;;) {
    const texto = await linea('\nOtros correos: ');
    if (texto === '') return;
    const { correos, error } = texto === 'QUITAR' ? { correos: [] } : leerAdicionales(texto, correo);
    if (error) {
      console.log(`${error} Escribe la lista de nuevo.`);
      continue;
    }
    guardarAdicionales(correos);
    console.log(correos.length ? `Listo. También reciben: ${correos.join(', ')}.` : 'Listo. No hay correos adicionales.');
    return;
  }
}

async function preguntarPrincipal() {
  const previo = guardado()?.correo;
  console.log('CORREO REAL DE PRUEBA');
  console.log(previo ? `Hoy los correos de prueba llegan a ${previo}.` : 'Puedes recibir los correos de la aplicación en tu buzón, con Resend.');
  console.log(previo ? 'Escribe otro correo para cambiarlo, o el mismo para cambiar la clave. Solo Enter deja todo igual.' : 'Solo Enter sigue sin correo real: todo llega al buzón de este equipo.');
  if (previo) console.log('Escribe QUITAR para volver a usar solo el buzón de este equipo.');
  for (;;) {
    const correo = await linea('\nTu correo de pruebas: ');
    if (correo === '') {
      if (!previo) await guardar();
      return Boolean(previo);
    }
    if (previo && correo === 'QUITAR') {
      await guardar();
      console.log('Listo. Los correos llegan solo al buzón de este equipo.');
      return false;
    }
    if (!correoValido(correo)) {
      console.log('Ese correo no sirve para la prueba. Escríbelo sin «+», como nombre@correo.com.');
      continue;
    }
    console.log('Ahora la clave de Resend. Pégala con clic derecho: no se ve mientras la escribes.');
    const clave = await oculta('Clave de Resend: ');
    if (clave === '') {
      console.log('No escribiste la clave. No se cambió nada.');
      return Boolean(previo);
    }
    if (!claveValida(clave)) {
      console.log('Esa no parece una clave de Resend: empieza por re_. Inténtalo de nuevo.');
      continue;
    }
    await guardar({ correo, clave });
    console.log(`Listo. Los correos de prueba llegan a ${correo} y a sus alias. La clave quedó cifrada en este equipo.`);
    return true;
  }
}

async function linea(texto) {
  const lector = createInterface({ input: process.stdin, output: process.stdout });
  const fin = new Promise(listo => lector.once('close', () => listo('')));
  const respuesta = await Promise.race([lector.question(texto).catch(() => ''), fin]);
  lector.close();
  return respuesta.trim();
}

/** Muestra un punto por letra. Ctrl+C cancela. */
function oculta(texto) {
  process.stdout.write(texto);
  const { stdin } = process;
  return new Promise(listo => {
    let valor = '';
    const terminar = respuesta => {
      stdin.off('data', leer);
      stdin.setRawMode?.(false);
      stdin.pause();
      process.stdout.write('\n');
      listo(respuesta.trim());
    };
    const leer = parte => {
      for (const letra of parte) {
        if (letra === '\r' || letra === '\n') return terminar(valor);
        if (letra === '\u0003') return terminar('');
        if (letra === '\b' || letra === '\u007f') {
          if (valor) process.stdout.write('\b \b');
          valor = valor.slice(0, -1);
        } else if (letra > ' ' && letra <= '~') {
          valor += letra;
          process.stdout.write('•');
        }
      }
    };
    stdin.setRawMode?.(true);
    stdin.setEncoding('utf8');
    stdin.on('data', leer);
    stdin.resume();
  });
}

/** El texto viaja por la entrada estándar: no aparece en la lista de procesos. */
function dpapi(accion, texto) {
  const [leer, escribir] = accion === 'Protect'
    ? ['[Text.Encoding]::UTF8.GetBytes($t)', '[Convert]::ToBase64String($r)'] : ['[Convert]::FromBase64String($t)', '[Text.Encoding]::UTF8.GetString($r)'];
  const orden = `$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;$t=[Console]::In.ReadToEnd();$r=[Security.Cryptography.ProtectedData]::${accion}(${leer},$null,'CurrentUser');[Console]::Out.Write(${escribir})`;
  return new Promise((listo, fallar) => {
    const hijo = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', orden], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    let salida = '';
    hijo.stdout.on('data', parte => { salida += parte; });
    hijo.once('error', () => fallar(new Error('no se pudo usar el cifrado de Windows.')));
    hijo.once('close', estado => (estado === 0 && salida ? listo(salida) : fallar(new Error('la clave de Resend no se pudo leer con este usuario de Windows.'))));
    hijo.stdin.end(texto);
  });
}
