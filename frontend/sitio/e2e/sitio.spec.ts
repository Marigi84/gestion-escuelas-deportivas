import { expect, test } from '@playwright/test';

const esCelular = (ancho: number) => ancho < 1024;

test.beforeEach(async ({ page }) => {
  // El mapa de Google no hace falta para estas pruebas.
  await page.route(/google\.com\/maps/, (r) => r.abort());
  await page.goto('/');
});

test('se ve sin desplazamiento horizontal', async ({ page }) => {
  const desborde = await page.evaluate(() => {
    window.scrollTo(500, window.scrollY);
    return window.scrollX;
  });
  expect(desborde).toBe(0);
});

test('el HTML llega armado con título, descripción e imagen para compartir', async ({ page, request }) => {
  const html = await (await request.get('/')).text();
  expect(html).toContain('<h1');
  await expect(page).toHaveTitle(/.+/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /^https:\/\//);
  expect((await request.get('/sitemap.xml')).ok()).toBe(true);
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap:');
});

test('el menú baja a la sección elegida', async ({ page, viewport }) => {
  if (esCelular(viewport!.width)) {
    const boton = page.getByRole('button', { name: 'Abrir el menú' });
    await boton.click();
    await expect(page.getByRole('button', { name: 'Cerrar el menú' })).toHaveAttribute('aria-expanded', 'true');
  }
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Categorías' }).click();
  await expect(page.locator('#categorias')).toBeInViewport();
  if (esCelular(viewport!.width)) await expect(page.locator('#menu')).toBeHidden();
});

test('"Ver detalle" abre la actividad y se cierra con Esc', async ({ page }) => {
  const boton = page.locator('#actividades').getByRole('button', { name: /Ver detalle/ }).first();
  await boton.scrollIntoViewIfNeeded();
  await boton.click();
  const ventana = page.getByRole('dialog');
  await expect(ventana).toBeVisible();
  await expect(ventana.getByRole('heading', { level: 3 })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ventana).toBeHidden();
});

test('la galería muestra la foto grande y pasa a la siguiente', async ({ page }) => {
  const primera = page.locator('#galeria').getByRole('button', { name: /Ver foto 1/ });
  await primera.scrollIntoViewIfNeeded();
  await primera.click();
  const contador = page.locator('.visor__contador');
  await expect(contador).toHaveText(/^1 \//);
  await page.getByRole('button', { name: 'Foto siguiente' }).click();
  await expect(contador).toHaveText(/^2 \//);
});

test('las fotos de abajo cargan recién cuando se llega a ellas', async ({ page }) => {
  await expect(page.locator('#galeria img').first()).toHaveAttribute('loading', 'lazy');
  await expect(page.locator('.portada__foto img')).toHaveAttribute('fetchpriority', 'high');
});

test('WhatsApp e Inscribite abren en una pestaña nueva', async ({ page, viewport }) => {
  const whatsapp = esCelular(viewport!.width) && viewport!.width < 760
    ? page.getByRole('link', { name: 'Consultar por WhatsApp' }).last()
    : page.locator('.portada').getByRole('link', { name: /Consultar por WhatsApp/ });
  await expect(whatsapp).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+\?text=/);
  await expect(whatsapp).toHaveAttribute('target', '_blank');
  const inscribite = page.locator('.portada').getByRole('link', { name: 'Inscribite' });
  await expect(inscribite).toHaveAttribute('target', '_blank');
});
