import { expect, type Page } from '@playwright/test';

/** Abre la aplicación con conexión y espera a que el service worker la controle (necesita una recarga). */
export async function abrirYEsperarServiceWorker(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByText('En línea', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Datos actualizados el \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/)).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await expect(page.getByText(/^Datos actualizados el/)).toBeVisible();
}

/**
 * Carga un cobro desde "Registrar pago": busca al alumno, pone el importe de esa deuda, elige la forma de pago y
 * confirma. Con o sin conexión el pago pasa por la bandeja.
 */
export async function cargarImporte(page: Page, busqueda: string, deuda: string, importe: string, forma = 'Efectivo'): Promise<void> {
  await page.getByRole('link', { name: 'Registrar pago' }).click();
  await page.getByLabel('Buscar alumno').fill(busqueda);
  await page.getByRole('button', { name: new RegExp(busqueda, 'i') }).first().click();
  await page.getByLabel(`Importe a cobrar de ${deuda}`).fill(importe);
  await page.getByLabel('Forma de pago').selectOption({ label: forma });
  await page.getByRole('button', { name: 'Registrar pago' }).click();
  await expect(page.getByText(/guardado en la bandeja/)).toBeVisible();
}
