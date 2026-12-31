import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** P-08 y P-09 (#66, #67) en un celular: sin faltas de accesibilidad ni desplazamiento horizontal. La API se simula. */
const MES = {
  periodo: '2027-04', estado: 'sin_abrir', puedeAbrirse: true, monto: '30000.00', fechaVencimiento: '2027-04-10', descuentoHermanos: 10,
  recargos: [{ porcentaje: 10, alVencer: true, fechaAplicacion: '2027-04-11' }, { porcentaje: 5, alVencer: false, fechaAplicacion: '2027-04-20' }],
  abiertoEn: null, abiertoPor: null, resumen: { cuotas: 152, conDescuento: 31, conSaldoAFavor: 6 },
};
const ABIERTO = { ...MES, estado: 'abierto', puedeAbrirse: false, abiertoEn: '2027-04-05T15:00:00Z', abiertoPor: 'Ana Ejemplo' };
const ESTADOS = ['sin_cobro', 'abierto', 'abierto', 'sin_abrir', ...Array<string>(8).fill('sin_abrir')];
const RESPUESTAS: Record<string, object> = {
  '/csrf': { token: 't' },
  '/meses': {
    anio: 2027, mesEnCurso: '2027-04',
    meses: ESTADOS.map((estado, i) => ({
      periodo: `2027-${String(i + 1).padStart(2, '0')}`, estado, puedeAbrirse: i === 3,
      monto: estado === 'abierto' ? '30000.00' : null, fechaVencimiento: estado === 'abierto' ? `2027-0${i + 1}-10` : null,
    })),
  },
  '/meses/2027-04': MES,
  '/meses/2027-03': { ...ABIERTO, periodo: '2027-03' },
  '/montos-cuota': {
    montos: [
      { id: '3', monto: '35000.00', fechaDesde: '2027-05-01', estado: 'futuro' },
      { id: '2', monto: '30000.00', fechaDesde: '2027-01-01', estado: 'vigente' },
      { id: '1', monto: '25000.00', fechaDesde: '2026-08-01', estado: 'anterior' },
    ],
  },
};

async function abrir(page: Page, ruta: string, sesion = 'admin') {
  await page.addInitScript((s) => localStorage.setItem('sesion-simulada', s), sesion);
  await page.route('**/api/v1/**', async (r) => {
    const camino = new URL(r.request().url()).pathname.replace('/api/v1', '');
    if (camino === '/meses/2027-04/apertura') {
      await new Promise((listo) => setTimeout(listo, 700));
      return r.fulfill({ status: 201, json: ABIERTO });
    }
    return RESPUESTAS[camino] ? r.fulfill({ json: RESPUESTAS[camino] }) : r.fulfill({ status: 404, json: {} });
  });
  await page.goto(ruta);
}

async function revisar(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.simulador').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

for (const [ruta, sesion, texto] of [
  ['/cuotas/meses?anio=2027', 'admin', 'Abril de 2027 todavía no está abierto.'],
  ['/cuotas/meses?anio=2027', 'soporte', 'Abril de 2027 todavía no está abierto.'],
  ['/cuotas/meses/2027-04', 'admin', 'Se van a generar 152 cuotas, una por alumno activo.'],
  ['/cuotas/meses/2027-03', 'admin', '31, con el 10 %'],
] as const) {
  test(`${ruta} (${sesion}) es accesible y entra en un celular`, async ({ page }) => {
    await abrir(page, ruta, sesion);
    await expect(page.getByText(texto)).toBeVisible();
    await expect(page.locator('.esqueleto')).toHaveCount(0);
    await revisar(page);
  });
}

test('abrir el mes: pide confirmación, muestra que está en curso y termina en el resultado', async ({ page }) => {
  await abrir(page, '/cuotas/meses?anio=2027');
  await page.getByRole('link', { name: 'Revisar y abrir' }).click();
  // Con el teclado: en un celular, el simulador de sesión del entorno de desarrollo queda encima del botón.
  await page.getByRole('button', { name: 'Abrir el mes' }).press('Enter');
  await expect(page.getByRole('dialog', { name: '¿Abrir abril de 2027?' })).toBeVisible();
  await revisar(page);
  await page.getByRole('button', { name: 'Sí, abrir el mes' }).click();
  await expect(page.getByRole('button', { name: 'Abriendo el mes…' })).toBeDisabled();
  await expect(page.getByText('quedó abierto y se generaron 152 cuotas.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Abril de 2027' })).toBeFocused();
  await revisar(page);
});

test('en computadora, el menú sigue marcado adentro de un mes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, '/cuotas/meses/2027-04');
  await expect(page.getByRole('link', { name: 'Meses y monto', exact: true })).toHaveAttribute('aria-current', 'page');
});
