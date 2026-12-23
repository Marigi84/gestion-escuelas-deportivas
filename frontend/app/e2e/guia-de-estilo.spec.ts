import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Criterios de #43: la guía se ve con los colores de dos escuelas, cumple contraste AA y se usa con teclado. */

async function faltasDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.simulador').analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

const colorDelBoton = (page: Page) =>
  page.getByRole('button', { name: 'Registrar pago' }).evaluate((b) => getComputedStyle(b).backgroundColor);

for (const [nombre, ancho] of [['celular', 360], ['tablet', 768], ['computadora', 1280]] as const) {
  test(`en ${nombre} cumple AA con los colores de dos escuelas y no se desplaza de costado`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/guia-de-estilo');
    await expect(page.getByRole('heading', { name: 'Guía de estilo' })).toBeVisible();
    for (const seccion of ['Botones', 'Campos', 'Tablas', 'Avisos', 'Diálogos']) {
      await expect(page.getByRole('heading', { name: seccion, exact: true })).toBeVisible();
    }

    expect(await colorDelBoton(page)).toBe('rgb(61, 152, 44)');
    expect(await faltasDeAccesibilidad(page)).toEqual([]);

    await page.getByRole('radio', { name: 'Club Demo Vóley' }).check();
    expect(await colorDelBoton(page)).toBe('rgb(31, 63, 168)');
    expect(await faltasDeAccesibilidad(page)).toEqual([]);

    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(sobra).toBe(0);
  });
}

test('con un color muy claro los textos se ajustan solos y siguen cumpliendo AA', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/guia-de-estilo');
  await page.getByRole('radio', { name: 'Otro color' }).check();
  await expect(page.getByLabel('Color', { exact: true })).toHaveValue('#ffe600');
  expect(await faltasDeAccesibilidad(page)).toEqual([]);
});

test('el diálogo se usa solo con el teclado', async ({ page }) => {
  await page.goto('/guia-de-estilo');
  const abrir = page.getByRole('button', { name: 'Abrir un diálogo de ejemplo' });
  const dialogo = page.getByRole('dialog', { name: '¿Anular este pago?' });
  await abrir.focus();

  // Se abre con Enter, el foco entra y Escape lo cierra y lo devuelve al botón.
  await page.keyboard.press('Enter');
  await expect(dialogo).toBeVisible();
  expect(await dialogo.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  expect(await faltasDeAccesibilidad(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();
  await expect(abrir).toBeFocused();

  // Sin motivo muestra el error debajo del campo y deja el foco ahí; con motivo, se completa.
  await page.keyboard.press('Enter');
  const motivo = dialogo.getByLabel('Motivo');
  await motivo.focus();
  await page.keyboard.press('Enter');
  await expect(motivo).toBeFocused();
  await expect(motivo).toHaveAccessibleDescription(/Escribí el motivo de la anulación/);
  await page.keyboard.type('Se cargó dos veces');
  await page.keyboard.press('Enter');
  await expect(dialogo).toBeHidden();
  await expect(page.getByText('Pago anulado.')).toBeVisible();
});
