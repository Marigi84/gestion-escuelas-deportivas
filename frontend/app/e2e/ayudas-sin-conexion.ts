import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** El proxy por el que el navegador pide todo (e2e/proxy-de-red.mjs). Con la red cortada destruye el socket de cada pedido. */
const PROXY = 'http://localhost:4175/__control';

/** Corta (o devuelve) la red del navegador, igual en chromium, firefox y webkit. */
export async function cortarRed(request: APIRequestContext, cortada: boolean): Promise<void> {
  const respuesta = await request.post(`${PROXY}/red`, { data: { cortada } });
  expect(await respuesta.json()).toEqual({ cortada });
}

/** `true` cuando la copia guardada en IndexedDB es de `desde` en adelante (la descarga nueva ya se escribió). */
function copiaGuardadaDesde(page: Page, desde: string): Promise<boolean> {
  return page.evaluate(
    (limite) =>
      new Promise<boolean>((resolver, rechazar) => {
        const abrir = indexedDB.open('sportgestor');
        abrir.onerror = () => rechazar(abrir.error);
        abrir.onsuccess = () => {
          const pedido = abrir.result.transaction('copia').objectStore('copia').getAll();
          pedido.onerror = () => rechazar(pedido.error);
          pedido.onsuccess = () => {
            abrir.result.close();
            resolver((pedido.result as { actualizadaEn: string }[]).some((c) => c.actualizadaEn >= limite));
          };
        };
      }),
    desde,
  );
}

/** Ingresa con el administrador de los datos ficticios (V100) desde la pantalla de ingreso. */
export async function ingresar(page: Page): Promise<void> {
  await page.getByLabel('Mail').fill('admin@escuela-demo.test');
  await page.getByLabel('Contraseña').fill('demo1234');
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

/**
 * Abre la aplicación con conexión y espera a que el service worker la controle (necesita una recarga).
 * Después de recargar espera la descarga NUEVA de la copia (GET /api/v1/copia-escuela) y a que quede escrita: si no,
 * "Datos actualizados" todavía es el de la copia vieja y la copia nueva llega a mitad de la prueba (con otros datos
 * del servidor o con otra hora).
 */
export async function abrirYEsperarServiceWorker(page: Page, { conIngreso = false } = {}): Promise<void> {
  await page.goto('/');
  if (conIngreso) await ingresar(page);
  await expect(page.getByText('En línea', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Datos actualizados el \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/)).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  const desde = new Date().toISOString();
  const copiaNueva = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/v1/copia-escuela' && r.ok());
  await page.reload();
  await copiaNueva;
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await expect.poll(() => copiaGuardadaDesde(page, desde)).toBe(true);
  await expect(page.getByText(/^Datos actualizados el/)).toBeVisible();
}

/**
 * Carga un cobro desde "Registrar pago": busca al alumno, pone el importe de esa deuda, elige la forma de pago y
 * confirma. Con o sin conexión el pago pasa por la bandeja.
 */
export async function cargarImporte(page: Page, busqueda: string, deuda: string, importe: string, forma = 'Efectivo'): Promise<void> {
  await elegirEnElMenu(page, 'Registrar pago');
  await page.getByLabel('Buscar alumno').fill(busqueda);
  await page.getByRole('button', { name: new RegExp(busqueda, 'i') }).first().click();
  await page.getByLabel(`Importe a cobrar de ${deuda}`).fill(importe);
  await page.getByLabel('Forma de pago').selectOption({ label: forma });
  await page.getByRole('button', { name: 'Registrar pago' }).click();
  await expect(page.getByText(/guardado en la bandeja/)).toBeVisible();
}

/** En el celular el menú está cerrado: lo abre y elige una opción. */
export async function elegirEnElMenu(page: Page, opcion: string): Promise<void> {
  await page.getByRole('button', { name: 'Menú', exact: true }).click();
  await page.getByRole('navigation').getByRole('link', { name: opcion, exact: true }).click();
}

/** El cierre de sesión aparece al abrir el menú. */
export async function tocarCerrarSesion(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Menú', exact: true }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
}
