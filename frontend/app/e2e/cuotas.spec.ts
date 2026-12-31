import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** P-08, P-09 y P-10 (#66 a #70) en un celular: sin faltas de accesibilidad ni desplazamiento horizontal. La API se simula. */
const MES = {
  periodo: '2027-04', estado: 'sin_abrir', puedeAbrirse: true, monto: '30000.00', fechaVencimiento: '2027-04-10', descuentoHermanos: 10,
  recargos: [{ porcentaje: 10, alVencer: true, fechaAplicacion: '2027-04-11' }, { porcentaje: 5, alVencer: false, fechaAplicacion: '2027-04-20' }],
  abiertoEn: null, abiertoPor: null, anulaciones: [], resumen: { cuotas: 152, conDescuento: 31, conSaldoAFavor: 6 },
};
const ABIERTO = { ...MES, estado: 'abierto', puedeAbrirse: false, abiertoEn: '2027-04-05T15:00:00Z', abiertoPor: 'Ana Ejemplo' };
const ESTADOS = ['sin_cobro', 'abierto', 'abierto', 'sin_abrir', ...Array<string>(8).fill('sin_abrir')];
const LUCAS = { id: '5', nombre: 'Lucas Maximiliano', apellido: 'De la Prueba Larga' };
const CUOTA = {
  id: '17', alumno: LUCAS, periodo: '2027-04', fechaVencimiento: '2027-04-10', estado: 'vencida', importe: '20000.00', recargo: '2700.00', pagado: '5000.00', saldo: '17700.00',
  monto: '30000.00', descuento: 10, generadaEn: '2027-04-05T15:00:00Z', anulacion: null,
  ajustes: [{ id: '1', importeAnterior: '27000.00', importeNuevo: '20000.00', motivo: 'Vino solo dos semanas', por: 'Ana Ejemplo', en: '2027-04-12T15:00:00Z' }],
  recargos: [
    { id: '8', porcentaje: 10, importe: '2700.00', pagado: '0.00', fechaAplicacion: '2027-04-11', estado: 'vigente', cierre: null },
    { id: '9', porcentaje: 5, importe: '1350.00', pagado: '0.00', fechaAplicacion: '2027-04-20', estado: 'condonado', cierre: { por: 'Ana Ejemplo', en: '2027-04-21T15:00:00Z', motivo: 'Avisó antes del vencimiento' } },
  ],
  pagos: [{ id: '3', fecha: '2027-04-08', formaDePago: 'Efectivo', importe: '5000.00', deRecargo: false }],
};
const RESPUESTAS: Record<string, object> = {
  '/cuotas': { datos: [CUOTA, { ...CUOTA, id: '18', estado: 'pagada', recargo: '0.00', saldo: '0.00' }], pagina: 0, tamano: 50, total: 2 },
  '/cuotas/17': CUOTA,
  '/meses/2027-02': { ...MES, periodo: '2027-02', estado: 'anulado', puedeAbrirse: false, anulaciones: [{ por: 'Ana Ejemplo', en: '2027-02-05T15:00:00Z', motivo: 'Fecha equivocada' }] },
  '/meses/2027-03/alumnos-sin-cuota': { alumnos: [{ ...LUCAS, importeSugerido: '30000.00', anulada: false }, { id: '6', nombre: 'Julia', apellido: 'Ejemplo', importeSugerido: '27000.00', anulada: true }] },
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
  ['/cuotas/meses/2027-02', 'admin', 'Aperturas anuladas'],
  ['/cuotas?periodo=todos', 'admin', '2 cuotas'],
  ['/cuotas/17', 'admin', 'Avisó antes del vencimiento'],
  ['/cuotas/17', 'soporte', 'Avisó antes del vencimiento'],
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
  await expect(page.getByRole('link', { name: 'Cuotas del mes', exact: true })).not.toHaveAttribute('aria-current', 'page');
});

for (const [ruta, boton, titulo] of [
  ['/cuotas/meses/2027-03', 'Anular la apertura', '¿Anular la apertura de marzo de 2027?'],
  ['/cuotas/meses/2027-03', 'Agregar cuota de Lucas Maximiliano De la Prueba Larga', 'Agregar la cuota de marzo de 2027'],
  ['/cuotas/17', 'Ajustar el importe', 'Ajustar la cuota de Lucas Maximiliano De la Prueba Larga'],
  ['/cuotas/17', 'Condonar', '¿Condonar el recargo de $ 2.700,00?'],
] as const) {
  test(`el diálogo "${titulo}" es accesible, entra en un celular y devuelve el foco`, async ({ page }) => {
    await abrir(page, ruta);
    await page.getByRole('button', { name: boton, exact: true }).press('Enter');
    await expect(page.getByRole('dialog', { name: titulo })).toBeVisible();
    await revisar(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: boton, exact: true })).toBeFocused();
  });
}

test('en computadora, adentro de una cuota el menú marca Cuotas del mes y no Meses y monto', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, '/cuotas/17');
  await expect(page.getByRole('link', { name: 'Cuotas del mes', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Meses y monto', exact: true })).not.toHaveAttribute('aria-current', 'page');
});
