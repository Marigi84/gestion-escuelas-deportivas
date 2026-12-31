// Prueba de humo de la aplicación publicada (#150): abre la dirección en un navegador y comprueba que
//   1. es la versión que se acaba de compilar (los mismos archivos que dist/index.html),
//   2. la API le contesta (también revisa que la acepte por CORS),
//   3. se ve la pantalla de ingreso.
// Uso: DIRECCION=https://app.sportgestor.com.ar node scripts/comprobar-publicada.mjs
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const direccion = process.env.DIRECCION;
if (!direccion) throw new Error('Falta DIRECCION.');
const INTENTOS = Number(process.env.INTENTOS ?? 6);
const ESPERA = Number(process.env.ESPERA ?? 10_000);
const principal = /src="(\/assets\/[^"]+\.js)"/.exec(readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8'))?.[1];
if (!principal) throw new Error('No se encontró el archivo principal en dist/index.html.');

async function comprobar(navegador) {
  // Cada intento empieza de cero: sin sesión y sin la copia que guarda la aplicación para abrir sin conexión.
  const contexto = await navegador.newContext({ locale: 'es-AR' });
  try {
    const pagina = await contexto.newPage();
    const sesion = pagina.waitForEvent('requestfinished', { predicate: (p) => p.url().endsWith('/api/v1/sesion') && p.method() === 'GET', timeout: 20_000 });
    sesion.catch(() => undefined);
    await pagina.goto(direccion, { timeout: 20_000 });
    if ((await pagina.locator(`script[src="${principal}"]`).count()) === 0) throw new Error('Todavía responde la versión anterior.');
    const estado = await sesion.then((p) => p.response()).then((r) => r?.status(), () => undefined);
    // Sin sesión, la API contesta 401: es lo esperado.
    if (estado !== 401) throw new Error(estado ? `La API contestó ${estado}.` : 'La aplicación no pudo comunicarse con la API.');
    await pagina.getByRole('heading', { name: 'Ingreso' }).waitFor({ timeout: 10_000 });
  } finally {
    await contexto.close();
  }
}

const navegador = await chromium.launch();
try {
  for (let intento = 1; ; intento++) {
    try {
      await comprobar(navegador);
      console.log(`${direccion} abre, es la versión nueva y se comunica con la API.`);
      break;
    } catch (error) {
      if (intento === INTENTOS) throw error;
      console.log(`Intento ${intento}: ${error.message.split('\n')[0]}`);
      await new Promise((listo) => setTimeout(listo, ESPERA));
    }
  }
} catch (error) {
  console.log(`::error::La aplicación publicada no funciona: ${error.message.split('\n')[0]} Qué hacer: docs/05-arquitectura/incidentes.md`);
  process.exitCode = 1;
} finally {
  await navegador.close();
}
