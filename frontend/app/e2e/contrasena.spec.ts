import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Pantallas de #50: contraseña olvidada (P-31), nueva contraseña (P-32) y cambiarla (P-22). La API se simula. */
async function sinFaltas(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.simulador').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/csrf', (r) => r.fulfill({ json: { token: 'token' } }));
});

test('contraseña olvidada: se pide el enlace con el teclado', async ({ page }) => {
  await page.route('**/api/v1/publico/restablecimientos-contrasena', (r) => r.fulfill({ status: 204 }));
  await page.goto('/ingreso');
  await page.getByRole('link', { name: 'Olvidé mi contraseña' }).press('Enter');
  await sinFaltas(page);
  await page.getByLabel('Mail').fill('admin@ejemplo.test');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'le enviamos un enlace' })).toBeVisible();
  await sinFaltas(page);
});

test('nueva contraseña: los errores se anuncian y un enlace vencido ofrece pedir otro', async ({ page }) => {
  await page.route('**/api/v1/publico/restablecimientos-contrasena/*', (r) =>
    r.fulfill({ status: 404, contentType: 'application/problem+json', json: { detail: 'El enlace venció o ya se usó. Pedí uno nuevo.' } }),
  );
  await page.goto('/nueva-contrasena/abc');
  const nueva = page.getByLabel('Contraseña nueva', { exact: true });
  await nueva.fill('corta');
  await page.keyboard.press('Enter');
  await expect(nueva).toHaveAccessibleDescription(/8 caracteres o más/);
  await sinFaltas(page);
  await page.getByLabel('Mostrar la contraseña').check();
  await expect(nueva).toHaveAttribute('type', 'text');
  await nueva.fill('nueva-1234');
  await page.getByLabel('Repetir la contraseña nueva').fill('nueva-1234');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(/El enlace venció/);
  await expect(page.getByRole('link', { name: 'Pedir otro enlace' })).toBeVisible();
  await sinFaltas(page);
});

test('cambiar contraseña: no tiene faltas de accesibilidad', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sesion-simulada', 'superadmin'));
  await page.goto('/cambiar-contrasena');
  await expect(page.getByLabel('Contraseña actual')).toBeVisible();
  await sinFaltas(page);
});
