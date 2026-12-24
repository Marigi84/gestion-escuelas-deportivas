import { expect, test, type Page } from '@playwright/test';
import { abrirYEsperarServiceWorker, cargarImporte, cortarRed, elegirEnElMenu, ingresar, tocarCerrarSesion } from './ayudas-sin-conexion.ts';

// Criterios de #39 (pagos sin conexión) con la aplicación compilada, su service worker y la red cortada de verdad.
// El navegador pide TODO por el proxy de e2e/proxy-de-red.mjs (puerto 4175), que con la red cortada destruye el socket de cada
// pedido, como cuando no hay internet. Es el mismo corte en chromium, firefox y webkit, y `navigator.onLine` sigue diciendo
// `true` (como con un Wi-Fi sin internet), así que la aplicación tiene que darse cuenta por sus propios pedidos.
// El servidor simulado (e2e/servidor-simulado.mjs) corre en el puerto 4174 y se maneja con rutas /__control.
//
// Por qué no `context.setOffline` en los tres motores: en WebKit, con un service worker controlando la página,
// `page.reload()` con `setOffline(true)` falla con "WebKit encountered an internal error": la emulación de WebKit rechaza
// también las navegaciones que contesta el service worker (https://github.com/microsoft/playwright/issues/42775, con
// @playwright/test 1.63.0 y WebKit 26.6; cerrado, con la etiqueta v1.64). Un Safari real sí abre desde el service
// worker sin red. En chromium sí anda y ejercita los eventos online/offline del navegador: está en
// e2e/sin-conexion-offline.spec.ts, que corre solo en chromium.
const CONTROL = 'http://localhost:4174/__control';

interface EstadoServidor {
  operaciones: number;
  pedidosDePago: number;
  cierresDeSesion: number;
}

test.beforeEach(async ({ request }) => {
  await cortarRed(request, false);
  await request.post(`${CONTROL}/reiniciar`);
});

async function estadoDelServidor(request: import('@playwright/test').APIRequestContext): Promise<EstadoServidor> {
  return (await request.get(`${CONTROL}/estado`)).json();
}

/** Carga una cuota de diciembre en efectivo. */
const cargarCuota = (page: Page, busqueda: string, importe: string) => cargarImporte(page, busqueda, 'Cuota diciembre 2026', importe);

test('(a) con la red cortada la aplicación abre desde el service worker y muestra "Sin conexión" y la fecha de la copia', async ({ page, request }) => {
  await abrirYEsperarServiceWorker(page);
  const fecha = await page.getByText(/^Datos actualizados el/).textContent();

  await cortarRed(request, true);
  await page.reload();
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
  await expect(page.getByText(fecha!)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Menú', exact: true })).toBeVisible();

  // Se puede navegar sin red, por el menú y entrando directo a una dirección.
  await elegirEnElMenu(page, 'Registrar pago');
  await expect(page.getByRole('heading', { name: 'Registrar pago' })).toBeVisible();
  await page.goto('/cobros/pendientes');
  await expect(page.getByRole('heading', { name: 'Pagos pendientes de envío' })).toBeVisible();
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();
});

test('(b) sin conexión un pago queda Pendiente en la bandeja y la deuda mostrada no cambia', async ({ page, request }) => {
  await abrirYEsperarServiceWorker(page);
  await cortarRed(request, true);
  await page.reload();
  await expect(page.getByText('Sin conexión', { exact: true })).toBeVisible();

  await cargarCuota(page, 'Quiroga', '15000');
  await expect(page.getByText('Se enviará cuando vuelva la conexión.')).toBeVisible();

  // Sigue pendiente y no se mandó nada.
  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  const pago = page.getByRole('list', { name: 'Pagos por enviar' }).getByRole('listitem');
  await expect(pago).toHaveCount(1);
  await expect(pago).toContainText('Quiroga, Sofía');
  await expect(pago).toContainText('$ 15.000,00');
  await expect(pago).toContainText('Estado: Pendiente');
  await expect(page.getByRole('link', { name: '1 pago pendiente' })).toBeVisible();

  // La deuda de la copia no se descuenta; los pendientes se muestran aparte.
  await elegirEnElMenu(page, 'Registrar pago');
  await page.getByLabel('Buscar alumno').fill('Quiroga');
  await page.getByRole('button', { name: /Quiroga/ }).click();
  await expect(page.getByRole('row', { name: /Cuota diciembre 2026 \$ 15\.000,00/ })).toBeVisible();
  await expect(page.getByText('Pagos pendientes de envío: $ 15.000,00')).toBeVisible();

  // Sobrevive a cerrar y volver a abrir la aplicación.
  await page.reload();
  await page.goto('/cobros/pendientes');
  await expect(pago).toContainText('Estado: Pendiente');
});

test('(c) al volver la conexión, con el corte a mitad del envío, el servidor queda con UNA sola operación y la bandeja la confirma', async ({ page, request }) => {
  await abrirYEsperarServiceWorker(page);
  await cortarRed(request, true);
  await page.reload();
  await cargarCuota(page, 'Paredes', '7500.50');
  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  await expect(page.getByText('Estado: Pendiente')).toBeVisible();
  expect((await estadoDelServidor(request)).pedidosDePago).toBe(0);

  // El servidor guardará el pago pero la respuesta se perderá: la aplicación tiene que reintentar con el mismo id.
  await request.post(`${CONTROL}/cortar-proxima-respuesta`);
  await cortarRed(request, false);

  const confirmados = page.getByRole('list', { name: 'Últimos confirmados' });
  await expect(confirmados).toContainText('Paredes, Joaquín · $ 7.500,50 · Confirmado', { timeout: 20_000 });
  await expect(page.getByRole('list', { name: 'Pagos por enviar' })).toHaveCount(0);
  await expect(page.getByText('En línea', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '0 pagos pendientes' })).toBeVisible();

  const servidor = await estadoDelServidor(request);
  expect(servidor.operaciones).toBe(1);
  expect(servidor.pedidosDePago).toBe(2); // el original (respuesta perdida) y el reintento con el mismo id
});

test('(d) el pago con una forma de pago deshabilitada queda Rechazado con su motivo y sigue ahí después de recargar', async ({ page, request }) => {
  await abrirYEsperarServiceWorker(page);
  // Mientras la aplicación estaba abierta, la escuela dejó de aceptar efectivo (RN-11, S-18).
  await request.post(`${CONTROL}/deshabilitar-forma-pago`, { data: { formaPagoId: 1 } });

  await cargarCuota(page, 'Ferreyra', '15000');
  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  const pago = page.getByRole('list', { name: 'Pagos por enviar' }).getByRole('listitem');
  await expect(pago).toContainText('Estado: Rechazado');
  await expect(pago).toContainText('Motivo: La forma de pago no está habilitada en la escuela. (RN-11)');
  await expect(pago.getByRole('button', { name: 'Corregir y reenviar' })).toBeVisible();

  await page.reload();
  await expect(pago).toContainText('Estado: Rechazado');
  await expect(pago).toContainText('(RN-11)');
  expect((await estadoDelServidor(request)).operaciones).toBe(0);

  // Descartar pide confirmación.
  await pago.getByRole('button', { name: 'Descartar' }).click();
  const dialogo = page.getByRole('dialog', { name: '¿Descartar este pago?' });
  await expect(dialogo).toContainText('Es plata que la familia ya entregó');
  await dialogo.getByRole('button', { name: 'No, conservarlo' }).click();
  await expect(pago).toHaveCount(1);
  await pago.getByRole('button', { name: 'Descartar' }).click();
  await page.getByRole('button', { name: 'Sí, descartar' }).click();
  await expect(page.getByText('No hay pagos por enviar.')).toBeVisible();
});

test('(e) con un pago pendiente "Cerrar sesión" no cierra y avisa con un enlace a la bandeja', async ({ page, request }) => {
  await abrirYEsperarServiceWorker(page);
  await cortarRed(request, true);
  await page.reload();
  await cargarCuota(page, 'Ruiz', '15000');

  await tocarCerrarSesion(page);
  const aviso = page.getByRole('alert');
  await expect(aviso).toContainText('No se puede cerrar la sesión: hay 1 pago sin enviar.');
  await aviso.getByRole('link', { name: 'Pagos pendientes de envío' }).click();
  await expect(page.getByRole('heading', { name: 'Pagos pendientes de envío' })).toBeVisible();

  await cortarRed(request, false);
  // Con conexión el pago se envía y recién entonces se puede cerrar la sesión.
  await expect(page.getByRole('list', { name: 'Últimos confirmados' })).toContainText('Ruiz, Valentina', { timeout: 20_000 });
  expect((await estadoDelServidor(request)).cierresDeSesion).toBe(0);
  await tocarCerrarSesion(page);
  await expect(page).toHaveURL(/\/ingreso$/);
  expect((await estadoDelServidor(request)).cierresDeSesion).toBe(1);
});

test('(f) un alumno dado de baja puede pagar lo que debe sin conexión, sin volver a darlo de alta (RN-32)', async ({ page, request }) => {
  await abrirYEsperarServiceWorker(page);
  await cortarRed(request, true);
  await page.reload();
  await elegirEnElMenu(page, 'Registrar pago');
  await page.getByLabel('Buscar alumno').fill('Ferreyra');
  await expect(page.getByRole('button', { name: /Ferreyra, Bautista · 2016 · dado de baja/ })).toBeVisible();
  await cargarCuota(page, 'Ferreyra', '15000');

  await cortarRed(request, false);
  await page.getByRole('link', { name: 'Ver pagos pendientes' }).click();
  await expect(page.getByRole('list', { name: 'Últimos confirmados' })).toContainText('Ferreyra, Bautista · $ 15.000,00 · Confirmado', { timeout: 20_000 });
  expect((await estadoDelServidor(request)).operaciones).toBe(1);
});

test('(g) si la sesión venció mientras no había conexión, al volver pide ingresar y recién entonces envía el pago', async ({ page, request }) => {
  await abrirYEsperarServiceWorker(page);
  await cortarRed(request, true);
  await page.reload();
  await cargarCuota(page, 'Ruiz', '15000');
  await request.post(`${CONTROL}/vencer-sesion`);
  await cortarRed(request, false);

  await expect(page.getByRole('heading', { name: 'Ingreso' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('En este dispositivo hay 1 pago sin enviar.')).toBeVisible();
  expect((await estadoDelServidor(request)).operaciones).toBe(0);

  await ingresar(page);
  await expect(page.getByRole('heading', { name: 'Registrar pago' })).toBeVisible();
  await expect(page.getByRole('link', { name: '0 pagos pendientes' })).toBeVisible({ timeout: 20_000 });
  expect((await estadoDelServidor(request)).operaciones).toBe(1);
});
