import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Pantallas de #49: ingreso (P-30) y elegir escuela (P-01), con teclado y sin faltas de accesibilidad. La API se simula. */
const RECHAZO = 'El mail o la contraseña no son correctos. Después de 5 intentos fallidos, el ingreso se bloquea por 15 minutos.';

async function faltasDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.simulador').analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

test('ingreso: se completa con el teclado y el error se anuncia', async ({ page }) => {
  await page.route('**/api/v1/csrf', (r) => r.fulfill({ json: { token: 'token' } }));
  await page.route('**/api/v1/sesion', (r) => r.fulfill({ status: 401, contentType: 'application/problem+json', json: { detail: RECHAZO } }));
  await page.goto('/ingreso');
  expect(await faltasDeAccesibilidad(page)).toEqual([]);
  await page.getByLabel('Mail').fill('admin@ejemplo.test');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Contraseña')).toBeFocused();
  await page.keyboard.type('incorrecta');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(RECHAZO);
  await expect(page.getByLabel('Contraseña')).toHaveValue('');
  expect(await faltasDeAccesibilidad(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('elegir escuela: muestra las escuelas y no tiene faltas de accesibilidad', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sesion-simulada', 'admin-sin-escuela'));
  await page.route('**/api/v1/sesion/escuelas', (r) =>
    r.fulfill({ json: { escuelas: [{ codigo: 'club-vecino', nombre: 'Club Vecino' }, { codigo: 'rojas-fc', nombre: 'Rojas FC' }] } }),
  );
  await page.goto('/');
  await expect(page).toHaveURL(/\/elegir-escuela$/);
  await expect(page.getByRole('list').getByRole('button')).toHaveText([/Club Vecino/, /Rojas FC/]);
  expect(await faltasDeAccesibilidad(page)).toEqual([]);
});
