import { expect, test, type Page } from '@playwright/test';

/** Junta los errores de la consola y de la página mientras corre la prueba. */
function errores(page: Page): string[] {
  const lista: string[] = [];
  page.on('console', (m) => m.type() === 'error' && lista.push(m.text()));
  page.on('pageerror', (e) => lista.push(e.message));
  return lista;
}

test('abre sin errores en la consola y lleva al ingreso sin sesión', async ({ page }) => {
  const lista = errores(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/ingreso$/);
  await expect(page.getByRole('heading', { name: 'Ingreso' })).toBeVisible();
  expect(lista).toEqual([]);
});

test('el portal lleva a su propio ingreso', async ({ page }) => {
  await page.goto('/rojas-fc/portal');
  await expect(page).toHaveURL(/\/rojas-fc\/portal\/ingreso$/);
  await expect(page.getByRole('heading', { name: 'Ingreso al portal' })).toBeVisible();
});

test('con la sesión simulada de administrador vuelve a donde quería ir', async ({ page }) => {
  const lista = errores(page);
  // Acá no hay backend: sin estas respuestas, la consola muestra los 404 del listado.
  await page.route('**/api/v1/alumnos?*', (r) => r.fulfill({ json: { datos: [], pagina: 0, tamano: 50, total: 0 } }));
  await page.route('**/api/v1/categorias', (r) => r.fulfill({ json: { categorias: [] } }));
  await page.goto('/alumnos');
  await expect(page).toHaveURL(/\/ingreso$/);
  await page.getByLabel('Sesión simulada').selectOption('admin');
  await expect(page).toHaveURL(/\/alumnos$/);
  await expect(page.getByText('No hay alumnos activos')).toBeVisible();
  expect(lista).toEqual([]);
});

test('se puede instalar como PWA: manifiesto e íconos', async ({ page, request }) => {
  await page.goto('/ingreso');
  const enlace = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifiesto = await (await request.get(enlace!)).json();
  expect(manifiesto.name).toBe('SportGestor');
  expect(manifiesto.display).toBe('standalone');
  for (const icono of manifiesto.icons) {
    const respuesta = await request.get(icono.src);
    expect(respuesta.ok(), icono.src).toBe(true);
  }
  expect(manifiesto.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
});
