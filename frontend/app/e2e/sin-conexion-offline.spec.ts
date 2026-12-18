import { expect, test } from '@playwright/test';
import { abrirYEsperarServiceWorker, cargarImporte, cortarRed } from './ayudas-sin-conexion.ts';

// Variante de (a) y (c) con `context.setOffline`, que ejercita los eventos online/offline y `navigator.onLine` del
// navegador. Solo corre en chromium (ver playwright.sin-conexion.config.ts): en WebKit, con service worker,
// `setOffline` falla (https://github.com/microsoft/playwright/issues/42775). Los cinco criterios con corte de red por
// proxy, en los tres motores, están en e2e/sin-conexion.spec.ts.
const CONTROL = 'http://localhost:4174/__control';

test.beforeEach(async ({ request }) => {
  await cortarRed(request, false);
  await request.post(`${CONTROL}/reiniciar`);
});

test('(a, con setOffline) el navegador sin red abre desde el service worker y el indicador sigue al evento offline', async ({ page, context }) => {
  await abrirYEsperarServiceWorker(page);
  const fecha = await page.getByText(/^Datos actualizados el/).textContent();

  // Con la aplicación abierta, el evento offline alcanza para pasar a "Sin conexión".
  await context.setOffline(true);
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
  await expect(page.getByText(fecha!)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Menú de administración' })).toBeVisible();

  // Al volver la red llega el evento online y el indicador vuelve a "En línea".
  await context.setOffline(false);
  await expect(page.getByText('En línea', { exact: true })).toBeVisible();
});

test('(c, con setOffline) al volver la red, con el corte a mitad del envío, el servidor queda con UNA sola operación', async ({ page, context, request }) => {
  await abrirYEsperarServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await cargarImporte(page, 'Paredes', 'Cuota diciembre 2026', '7500.50');
  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  await expect(page.getByText('Estado: Pendiente')).toBeVisible();

  await request.post(`${CONTROL}/cortar-proxima-respuesta`);
  await context.setOffline(false);

  await expect(page.getByRole('list', { name: 'Últimos confirmados' })).toContainText('Paredes, Joaquín · $ 7.500,50 · Confirmado', { timeout: 20_000 });
  const servidor = await (await request.get(`${CONTROL}/estado`)).json();
  expect(servidor.operaciones).toBe(1);
  expect(servidor.pedidosDePago).toBe(2);
});
