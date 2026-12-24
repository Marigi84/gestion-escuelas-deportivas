import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Criterios de #41: cada rol ve su menú, con el color de su escuela; en el celular se abre y se cierra, también con teclado. */

async function entrarComo(page: Page, sesion: string, ruta: string) {
  await page.addInitScript((s) => localStorage.setItem('sesion-simulada', s), sesion);
  await page.goto(ruta);
}
const botonMenu = (page: Page) => page.getByRole('button', { name: 'Menú', exact: true });

async function faltasDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.simulador').analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const [sesion, ruta, nombre, opciones] of [
  ['admin', '/', 'Menú de administración', ['Inicio', 'Eventos', 'Indumentaria', 'Registrar pago', 'Pagos pendientes', 'Pagos y operaciones', 'Recibos', 'Devoluciones', 'Reportes']],
  ['tutor', '/rojas-fc/portal', 'Menú del portal', ['Mis alumnos', 'Pagos', 'Recibos']],
  ['superadmin', '/plataforma', 'Menú de la plataforma', ['Escuelas', 'Accesos en modo soporte']],
] as const) {
  test(`${sesion}: ve solo el menú de su rol`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await entrarComo(page, sesion, ruta);
    await expect(page.getByRole('navigation')).toHaveCount(1);
    await expect(page.getByRole('navigation', { name: nombre }).getByRole('link')).toHaveText([...opciones]);
    await expect(botonMenu(page)).toBeHidden();
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
    expect(await faltasDeAccesibilidad(page)).toEqual([]);
  });
}

test('en el celular el menú se abre, lleva a una pantalla y se cierra solo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await entrarComo(page, 'admin', '/');
  const menu = page.getByRole('navigation', { name: 'Menú de administración' });
  await expect(botonMenu(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeHidden();

  await botonMenu(page).click();
  await expect(menu).toBeVisible();
  expect(await faltasDeAccesibilidad(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

  await menu.getByRole('button', { name: 'Configuración' }).click();
  await menu.getByRole('link', { name: 'Administradores' }).click();
  await expect(page).toHaveURL(/\/administradores$/);
  await expect(menu).toBeHidden();

  // Al volver a abrirlo, el grupo de la pantalla actual está desplegado y la opción, marcada.
  await botonMenu(page).click();
  await expect(menu.getByRole('link', { name: 'Administradores' })).toHaveAttribute('aria-current', 'page');
});

test('en el celular el menú se usa solo con el teclado', async ({ page, browserName }) => {
  await entrarComo(page, 'admin', '/');
  const menu = page.getByRole('navigation', { name: 'Menú de administración' });
  await botonMenu(page).focus();
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(botonMenu(page)).toBeFocused();

  await page.keyboard.press('Enter');
  // Safari llega a los enlaces con Opción + Tab, salvo que se cambie en sus preferencias.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await page.keyboard.press(tab);
  await expect(menu.getByRole('link', { name: 'Inicio' })).toBeFocused();
  await page.keyboard.press(tab);
  await expect(menu.getByRole('button', { name: 'Alumnos' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press(tab);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/alumnos$/);
  await expect(page.locator('#contenido')).toBeFocused();
});

test('el menú y los botones usan el color de la escuela', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await entrarComo(page, 'admin', '/cobros/pendientes');
  const boton = page.getByRole('button', { name: 'Enviar ahora' });
  await expect(boton).toBeVisible();
  expect(await boton.evaluate((b) => getComputedStyle(b).getPropertyValue('--principal'))).toBe('#3D982C');
  await expect(page.locator('.escudo--iniciales')).toHaveText('RF');
});
