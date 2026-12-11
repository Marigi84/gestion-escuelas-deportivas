import { expect, test } from '@playwright/test';

const WHATSAPP = 'https://wa.me/5493543319871';

test('se ve sin desplazamiento horizontal (RNF-18)', async ({ page }) => {
  await page.goto('/');
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(ancho).toBeLessThanOrEqual(0);
});

test('presenta la plataforma, la personalización y el contacto (#103)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('La gestión de tu escuela deportiva');
  await expect(page.getByRole('heading', { name: 'Qué incluye' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Personalización' })).toBeVisible();
  for (const nivel of ['Estándar', 'Liviana', 'A medida']) {
    await expect(page.getByRole('heading', { name: nivel, exact: true })).toBeVisible();
  }
  const contacto = page.locator('#contacto');
  await expect(contacto.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', new RegExp(`^${WHATSAPP}`));
  await expect(contacto.getByRole('link', { name: 'hola@sportgestor.com.ar' })).toHaveAttribute('href', /^mailto:hola@sportgestor\.com\.ar/);
});

test('el menú lleva a cada sección', async ({ page }) => {
  await page.goto('/');
  const boton = page.getByRole('button', { name: 'Menú' });
  if (await boton.isVisible()) {
    await boton.click();
    await expect(boton).toHaveAttribute('aria-expanded', 'true');
  }
  await page.getByRole('navigation').getByRole('link', { name: 'Contacto' }).click();
  await expect(page).toHaveURL(/#contacto$/);
  await expect(page.getByRole('heading', { name: '¿Tenés una escuela deportiva?' })).toBeInViewport();
  if (await boton.isVisible()) await expect(boton).toHaveAttribute('aria-expanded', 'false');
});
