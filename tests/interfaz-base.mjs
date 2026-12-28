// Pantalla de ingreso: tipografía, temas, contraste, teclado y anchos. No necesita la API.
// node tests/interfaz-base.mjs "ruta al ejecutable de Chrome o Edge" ["carpeta de capturas"]
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { crearDirectorioQA, limpiarDirectorioQA } from "./directorio-qa.mjs";
import { join } from "node:path";
import { setTimeout as esperarMs } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import postcss from "postcss";
import tailwindcss from "tailwindcss";

const [navegador, capturas] = process.argv.slice(2);
assert(navegador, "Indica la ruta al ejecutable de Chrome o Edge.");
const proyecto = fileURLToPath(new URL("..", import.meta.url));
const web = join(proyecto, "apps", "web");
const archivoCss = join(web, "src", "app", "index.css");
const rutaFuente = "/fuentes/inter-latin-v20.woff2";
const [css, html, logo, fuente] = await Promise.all([
  readFile(archivoCss, "utf8"),
  readFile(join(web, "index.html"), "utf8"),
  readFile(join(web, "public", "master-express.png")),
  readFile(join(web, "public", rutaFuente.slice(1))),
]);
const estilos = await postcss([tailwindcss({ config: join(web, "tailwind.config.js") })])
  .process(css, { from: archivoCss });

const { outputFiles: [bundle] } = await build({
  absWorkingDir: proyecto, entryPoints: ["apps/web/src/app/main.tsx"], bundle: true, write: false, jsx: "automatic",
  loader: { ".css": "empty" },
  define: { "import.meta.env": "{}", "import.meta.hot": "undefined", "process.env.NODE_ENV": '"production"' },
  plugins: [{
    name: "alias-web",
    setup(contexto) {
      contexto.onResolve({ filter: /^@\// }, ({ path }) =>
        contexto.resolve("./apps/web/src/" + path.slice(2), { resolveDir: proyecto, kind: "import-statement" }));
    },
  }],
});

const pagina = html.replace('<script type="module" src="/src/app/main.tsx"></script>', '<script defer src="/prueba.js"></script>')
  .replace("</head>", '<link rel="stylesheet" href="/prueba.css" /></head>');
const inicioTema = pagina.match(/<script>([\s\S]*?)<\/script>/)[1];
const hashTema = createHash("sha256").update(inicioTema.replace(/\r\n/g, "\n")).digest("base64");
const recursos = {
  "/prueba.js": ["text/javascript", bundle.contents],
  "/prueba.css": ["text/css", estilos.css],
  [rutaFuente]: ["font/woff2", fuente],
  "/master-express.png": ["image/png", logo],
};
const servidor = createServer((peticion, respuesta) => {
  // Sin sesión: la pantalla de ingreso es lo único que se comprueba aquí.
  if (peticion.url === "/api/mi-sesion") return respuesta.writeHead(401).end("{}");
  const recurso = recursos[peticion.url];
  const documento = peticion.url === "/?sin-react"
    ? pagina.replace('<script defer src="/prueba.js"></script>', '')
    : pagina;
  const [tipo, contenido] = recurso || ["text/html; charset=utf-8", documento];
  respuesta.setHeader("Content-Type", tipo);
  respuesta.setHeader("Content-Security-Policy", `default-src 'none'; script-src 'self' 'sha256-${hashTema}'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'`);
  respuesta.end(contenido);
});
const perfil = await crearDirectorioQA("me-interfaz-");
const errores = [];
let proceso, conexion;

async function hasta(comprobar, detalle, intentos = 80) {
  for (let intento = 0; intento < intentos; intento++) {
    const resultado = await comprobar();
    if (resultado) return resultado;
    await esperarMs(80);
  }
  throw new Error(detalle);
}

try {
  await new Promise((resolver, rechazar) => servidor.listen(0, "127.0.0.1", resolver).once("error", rechazar));
  const origen = `http://127.0.0.1:${servidor.address().port}`;
  proceso = spawn(navegador, [
    "--headless", "--disable-background-networking", "--no-first-run", "--remote-debugging-port=0",
    `--user-data-dir=${perfil}`, "about:blank",
  ], { stdio: "ignore", windowsHide: true });
  let falloProceso;
  proceso.once("error", error => { falloProceso = error; });
  const puerto = await hasta(async () => {
    if (falloProceso) throw falloProceso;
    const contenido = await readFile(join(perfil, "DevToolsActivePort"), "utf8").catch(() => "");
    return Number(contenido.split("\n")[0]);
  }, "El navegador no habilitó su puerto local de depuración.", 250);
  const paginas = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json();
  conexion = new WebSocket(paginas.find(p => p.type === "page").webSocketDebuggerUrl);
  await new Promise((resolver, rechazar) => {
    conexion.addEventListener("open", resolver, { once: true });
    conexion.addEventListener("error", rechazar, { once: true });
  });

  const pendientes = new Map();
  let id = 0;
  conexion.addEventListener("message", evento => {
    const mensaje = JSON.parse(evento.data);
    if (mensaje.method === "Runtime.exceptionThrown") {
      const detalle = mensaje.params.exceptionDetails;
      errores.push(detalle.exception?.description || detalle.text);
    }
    if (!pendientes.has(mensaje.id)) return;
    const { resolver, rechazar } = pendientes.get(mensaje.id);
    pendientes.delete(mensaje.id);
    if (mensaje.error) rechazar(new Error(mensaje.error.message));
    else resolver(mensaje.result);
  });
  const enviar = (method, params = {}) => new Promise((resolver, rechazar) => {
    pendientes.set(++id, { resolver, rechazar });
    conexion.send(JSON.stringify({ id, method, params }));
  });
  const leer = async (funcion, ...args) => {
    const { result, exceptionDetails } = await enviar("Runtime.evaluate", {
      expression: `(${funcion})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  const verificar = (resultado, detalle) => { assert(resultado, detalle); console.log(`PASS ${detalle}`); };
  const texto = (valor, selector = "body") => leer((v, s) => document.querySelector(s)?.textContent.includes(v), valor, selector);
  const clicTexto = (valor, selector = "button") => leer((v, s) => {
    [...document.querySelectorAll(s)].find(e => e.textContent.trim().includes(v))?.click();
  }, valor, selector);
  const ir = (ruta) => enviar("Page.navigate", { url: origen + ruta });
  const ajustar = (width, height = 900) => enviar("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 1, mobile: false,
  });
  const enfoque = (selector) => leer(s => document.querySelector(s)?.focus(), selector);
  const emularSistema = (tema, movimiento = "reduce") => enviar("Emulation.setEmulatedMedia", { features: [
    { name: "prefers-reduced-motion", value: movimiento },
    { name: "prefers-color-scheme", value: tema },
  ] });
  const tecla = async (key, windowsVirtualKeyCode) => {
    const parametros = { key, code: key === " " ? "Space" : key, nativeVirtualKeyCode: windowsVirtualKeyCode, windowsVirtualKeyCode };
    await enviar("Input.dispatchKeyEvent", key === "Enter"
      ? { ...parametros, type: "keyDown", text: "\r", unmodifiedText: "\r" }
      : { ...parametros, type: "rawKeyDown" });
    await enviar("Input.dispatchKeyEvent", { ...parametros, type: "keyUp" });
  };
  const pantalla = async (nombre) => {
    if (!capturas) return;
    await mkdir(capturas, { recursive: true });
    const { data } = await enviar("Page.captureScreenshot", { format: "png", fromSurface: true });
    await writeFile(join(capturas, nombre + ".png"), Buffer.from(data, "base64"));
  };
  const aplicado = (tema) => leer(t => {
    const raiz = document.documentElement;
    return raiz.classList.contains("dark") === (t === "dark") && getComputedStyle(raiz).colorScheme === t;
  }, tema);
  const activadorTema = '[aria-label^="Tema visual:"]';
  const iconosTema = { Claro: "sun", Oscuro: "moon", Sistema: "monitor" };
  const comprobarActivador = async (nombre) => {
    verificar(await leer(([selector, etiqueta, icono]) => {
      const boton = document.querySelector(selector);
      return boton?.getAttribute("aria-label") === `Tema visual: ${etiqueta}`
        && boton.textContent.trim() === "" && boton.offsetWidth === 44 && boton.offsetHeight === 44
        && Boolean(boton.querySelector(`svg.lucide-${icono}[aria-hidden="true"]`));
    }, [activadorTema, nombre, iconosTema[nombre]]), `El botón compacto muestra y anuncia ${nombre}`);
  };
  const comprobarMenuTema = async (seleccionado) => {
    const opciones = await leer(iconos => [...document.querySelectorAll('[role="menuitemradio"]')].map(opcion => {
      const nombre = opcion.textContent.trim();
      return [nombre, Boolean(opcion.querySelector(`svg.lucide-${iconos[nombre]}`)),
        opcion.getAttribute("aria-checked") === "true", Boolean(opcion.querySelector("svg.lucide-circle"))];
    }), iconosTema);
    assert.deepEqual(opciones, Object.keys(iconosTema).map(nombre => [nombre, true, nombre === seleccionado, nombre === seleccionado]));
  };
  const cambiarTema = async (nombre, tema) => {
    await enfoque(activadorTema);
    await tecla("Enter", 13);
    await hasta(() => texto(nombre, '[role="menu"]'), "El selector no abrió con Enter.");
    await comprobarContraste("El menú de tema en portal usa los colores del documento y alcanza 4.5:1");
    await clicTexto(nombre, '[role="menuitemradio"]');
    await hasta(() => aplicado(tema), `No se aplicó ${tema}.`);
    await comprobarActivador(nombre);
  };
  const ancho = (esperado) => leer(w => {
    const documento = document.documentElement;
    return window.innerWidth === w && documento.scrollWidth <= documento.clientWidth;
  }, esperado);
  const contraste = () => leer(() => {
    const luminancia = (color) => {
      const canales = color.match(/[\d.]+/g).slice(0, 3).map(valor => Number(valor) / 255)
        .map(valor => valor <= 0.04045 ? valor / 12.92 : ((valor + 0.055) / 1.055) ** 2.4);
      return canales[0] * 0.2126 + canales[1] * 0.7152 + canales[2] * 0.0722;
    };
    const muestras = [
      [".acceso__panel", "label[for='correo']"],
      ["#correo", "#correo"], ["button[type='submit']", "button[type='submit']"],
      [".acceso__panel", "h1 + p"], ["#mensaje-acceso", "#mensaje-acceso"],
      [".acceso header", ".acceso header p"], [".acceso header", ".acceso header p + p"],
      [".acceso header", ".acceso header .text-primary"],
      ["[role='menu']", "[role='menuitemradio']"],
      ["[role='menuitemradio'][data-highlighted]", "[role='menuitemradio'][data-highlighted]"],
    ];
    return muestras.filter(([fondo, texto]) => document.querySelector(fondo) && document.querySelector(texto))
      .map(([fondo, texto]) => {
        const colorFondo = getComputedStyle(document.querySelector(fondo)).backgroundColor;
        const colorTexto = getComputedStyle(document.querySelector(texto)).color;
        const a = luminancia(colorFondo);
        const b = luminancia(colorTexto);
        return { texto, colorTexto, colorFondo, proporcion: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      });
  });
  const comprobarContraste = async (detalle) => {
    const muestras = await contraste();
    const fallos = muestras.filter(muestra => !(muestra.proporcion >= 4.5));
    assert.deepEqual(fallos, [], detalle);
    console.log(`PASS ${detalle}`);
  };
  const comprobarIngreso = async (tema) => {
    await comprobarContraste(`Contraste de las muestras de acceso en ${tema} ≥ 4.5:1`);
    for (const [width, height] of [[320, 568], [390, 660], [768, 1024], [1024, 768], [1440, 1050], [1920, 1080]]) {
      await ajustar(width, height);
      await hasta(() => ancho(width), `Ingreso desbordado a ${width} px.`);
      const composicion = await leer((modo) => {
        const marco = document.querySelector('.acceso__panel');
        const cabecera = marco.querySelector('header');
        const logo = cabecera.querySelector('img');
        const boton = marco.querySelector('button[type="submit"]');
        const luminanciaMedia = (elemento, propiedad) =>
          getComputedStyle(elemento)[propiedad].match(/[\d.]+/g).slice(0, 3)
            .reduce((suma, canal) => suma + Number(canal) / 3, 0);
        const superficies = [document.querySelector('.acceso'), marco, cabecera, marco.querySelector('#correo')];
        const rect = marco.getBoundingClientRect();
        const marca = cabecera.getBoundingClientRect();
        const formulario = marco.querySelector('section').getBoundingClientRect();
        const zonasTactiles = [
          cabecera.querySelector('button'),
          marco.querySelector('[aria-controls="contrasena"]'),
          marco.querySelector('a[href="/recuperar-contrasena"]'),
          marco.querySelector('input[name="remember"]').closest('label'),
          boton,
        ];
        return {
          distribucion: innerWidth >= 1024 ? marca.right <= formulario.left : marca.bottom <= formulario.top,
          zonasTactiles: zonasTactiles.every(elemento => elemento.getBoundingClientRect().height >= 44),
          alineado: Math.abs(rect.left + rect.width / 2 - document.documentElement.clientWidth / 2) < 3,
          superficie: superficies.every(elemento => modo === 'claro'
            ? luminanciaMedia(elemento, 'backgroundColor') > 200
            : luminanciaMedia(elemento, 'backgroundColor') < 70),
          marca: logo.naturalWidth > 0 && new URL(logo.currentSrc).pathname === '/master-express.png',
          formulario: boton.getBoundingClientRect().bottom < innerHeight && boton.offsetHeight >= 44,
        };
      }, tema);
      assert.deepEqual(composicion, {
        distribucion: true, zonasTactiles: true, alineado: true, superficie: true, marca: true, formulario: true,
      });
      console.log(`PASS Ingreso ${tema} centrado, coherente y visible a ${width} × ${height}`);
      await pantalla(`login-${tema}-${width}`);
    }
    const ambientacion = () => leer(() => {
      const acceso = document.querySelector('.acceso');
      const fondo = getComputedStyle(acceso);
      const controles = ['#correo', '#contrasena', 'button[type="submit"]'].map(selector => {
        const { x, y, width, height } = acceso.querySelector(selector).getBoundingClientRect();
        return Boolean(document.elementFromPoint(x + width / 2, y + height / 2)?.closest(selector));
      });
      return {
        capas: (fondo.backgroundImage.match(/radial-gradient/g) || []).length,
        animaciones: acceso.getAnimations({ subtree: true }).filter(animacion => {
          return animacion.effect.getComputedTiming().iterations === Infinity;
        }).length,
        transicion: getComputedStyle(acceso.querySelector('#correo')).transitionDuration,
        controles: controles.every(Boolean),
      };
    });
    assert.deepEqual(await ambientacion(), { capas: 3, animaciones: 0, transicion: '0s', controles: true });
    await emularSistema("light", "no-preference");
    verificar((await ambientacion()).animaciones === 0,
      `La ambientación ${tema} no ejecuta animaciones continuas con movimiento habilitado`);
    await emularSistema("light");
  };

  await enviar("Runtime.enable");
  await enviar("DOM.enable");
  await enviar("CSS.enable");
  await enviar("Page.bringToFront");
  await emularSistema("light");
  await ajustar(1440, 1050);
  await ir("/");
  await hasta(() => texto("Iniciar sesión"), "No apareció el ingreso.");
  await hasta(() => leer(() => document.querySelector("header img")?.naturalWidth > 0), "No cargó la marca en el ingreso.");
  await hasta(() => leer(() => document.fonts.status === "loaded"), "No terminó la carga tipográfica.");
  const { root } = await enviar("DOM.getDocument");
  for (const selector of [".acceso h1", ".acceso section p", "label[for='correo']"]) {
    const { nodeId } = await enviar("DOM.querySelector", { nodeId: root.nodeId, selector });
    const { fonts } = await enviar("CSS.getPlatformFontsForNode", { nodeId });
    verificar(fonts.some(fuente => fuente.familyName === "Inter" && fuente.isCustomFont && fuente.glyphCount > 0),
      `Inter local renderiza glifos en ${selector}`);
  }
  const desplazamiento = await leer(async () => {
    let total = 0;
    const acumular = entradas => {
      for (const entrada of entradas) if (!entrada.hadRecentInput) total += entrada.value;
    };
    const observador = new PerformanceObserver(lista => acumular(lista.getEntries()));
    observador.observe({ type: "layout-shift", buffered: true });
    await new Promise(resolver => requestAnimationFrame(() => requestAnimationFrame(resolver)));
    acumular(observador.takeRecords());
    observador.disconnect();
    return total;
  });
  verificar(desplazamiento < .02, `CLS del acceso antes de interacción: ${desplazamiento.toFixed(4)}`);
  verificar(await aplicado("light"), "El ingreso inicia en claro con el sistema claro");
  await tecla("Tab", 9);
  verificar(await leer(() => document.activeElement?.matches('button[aria-label^="Tema visual:"]:focus-visible')
    && getComputedStyle(document.activeElement).outlineWidth === "2px"), "El primer Tab enfoca el selector con contorno visible");
  await comprobarActivador("Sistema");
  await hasta(() => texto("Cambiar apariencia", '[role="tooltip"]'), "La ayuda del tema no es accesible al enfocar.");
  await tecla(" ", 32);
  await hasta(() => texto("Claro", '[role="menu"]'), "El selector no abrió con Espacio.");
  await comprobarMenuTema("Sistema");
  await tecla("ArrowDown", 40);
  verificar(await leer(() => document.activeElement?.matches('[role="menuitemradio"]')), "El menú responde a las flechas del teclado");
  await tecla("Escape", 27);
  verificar(await hasta(() => leer(s => !document.querySelector('[role="menu"]')
    && document.activeElement.matches(s), activadorTema), "Escape no devolvió el foco al selector."),
  "Escape cierra el menú de tema y devuelve el foco");
  const botonTema = await leer(s => {
    const { x, y, width, height } = document.querySelector(s).getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  }, activadorTema);
  await enfoque("#correo");
  await enviar("Input.dispatchMouseEvent", { type: "mouseMoved", ...botonTema });
  verificar(await hasta(() => texto("Cambiar apariencia", '[role="tooltip"]'), "No apareció el tooltip al pasar el puntero."),
    "La ayuda de apariencia se muestra al pasar el puntero en escritorio");
  await tecla("Escape", 27);
  await hasta(() => leer(() => !document.querySelector('[role="tooltip"]')), "Escape no cerró la ayuda del selector.");
  await enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
  await leer(() => { document.activeElement.blur(); });
  await comprobarIngreso("claro");
  await cambiarTema("Oscuro", "dark");
  await hasta(() => leer(s => !document.querySelector('[role="menu"]') && document.activeElement.matches(s),
    activadorTema), "El menú no devolvió el foco después de seleccionar Oscuro.");
  verificar(!(await texto("Cambiar apariencia", '[role="tooltip"]')),
    "Seleccionar un tema devuelve el foco sin volver a mostrar el tooltip");
  await enfoque(activadorTema);
  await tecla("Enter", 13);
  await hasta(() => texto("Oscuro", '[role="menu"]'), "El selector no abrió con Enter.");
  await comprobarMenuTema("Oscuro");
  await tecla("Escape", 27);
  await hasta(() => leer(s => !document.querySelector('[role="menu"]') && document.activeElement.matches(s),
    activadorTema), "Escape no cerró el menú reabierto ni devolvió el foco.");
  await leer(() => document.activeElement.blur());
  await comprobarIngreso("oscuro");
  await ir("/?sin-react");
  await hasta(() => leer(() => location.search === "?sin-react" && document.readyState === "complete"),
    "La comprobación previa al render no cargó el documento.");
  verificar(await aplicado("dark") && await leer(() => !document.querySelector("#root").hasChildNodes()
    && getComputedStyle(document.body).backgroundColor === "rgb(18, 20, 23)"),
  "El fondo oscuro y color-scheme se aplican antes de React con sistema claro");
  await ir("/");
  await hasta(() => texto("Iniciar sesión"), "La recarga no mostró el ingreso.");
  verificar(await aplicado("dark"), "La preferencia oscura persiste al recargar");
  await cambiarTema("Sistema", "light");
  await emularSistema("dark");
  verificar(await hasta(() => aplicado("dark"), "El sistema no cambió a oscuro."),
    "Sistema cambia a oscuro sin recargar");
  await emularSistema("light");
  verificar(await hasta(() => aplicado("light"), "El sistema no volvió a claro."),
    "Sistema vuelve a claro sin recargar");
  await ir("/?recarga-sistema");
  await hasta(() => texto("Iniciar sesión"), "La recarga en Sistema no mostró el ingreso.");
  verificar(await leer(() => localStorage.getItem("theme") === "system"
    && Boolean(document.querySelector('[aria-label="Tema visual: Sistema"]'))), "Sistema persiste al recargar");
  await ir("/Home");
  verificar(await hasta(() => texto("Iniciar sesión"), "La ruta /Home no abrió."), "La ruta /Home conserva el inicio existente");
  assert.deepEqual(errores, []);
  console.log("PASS Sin excepciones JavaScript sin manejar");
} catch (error) {
  if (errores.length) console.error(errores);
  throw error;
} finally {
  conexion?.close();
  if (proceso?.pid && proceso.exitCode === null && proceso.signalCode === null) {
    await new Promise(resolver => { proceso.once("exit", resolver); proceso.kill(); });
  }
  servidor.closeAllConnections();
  servidor.close();
  await limpiarDirectorioQA(perfil);
}
