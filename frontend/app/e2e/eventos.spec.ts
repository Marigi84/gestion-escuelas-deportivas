import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** P-11, P-12 y P-13 (#77, #78, #79) en un celular: sin faltas de accesibilidad ni desplazamiento horizontal. La API se simula. */
const EVENTO = { id: '1', nombre: 'Torneo de otoño de las categorías formativas', fecha: '2027-04-18', descripcion: 'Torneo ficticio de un día, con almuerzo', precio: '15000.00', anotados: 2 };
const LUCAS = { id: '5', nombre: 'Lucas Maximiliano', apellido: 'De la Prueba Larga' };
const ANULACION = { por: 'Ana Ejemplo', en: '2027-04-12T15:00:00Z', motivo: 'Avisó que no puede viajar' };
const INSCRIPCION = { id: '7', alumno: LUCAS, categoria: 2014, precio: '15000.00', pagado: '5000.00', saldo: '10000.00', estado: 'vigente', inscriptaEn: '2027-03-03T13:00:00Z', anulacion: null };
const PEDIDO = {
  id: '3', alumno: LUCAS, categoria: 2014, fecha: '2027-03-05', descripcion: 'Camiseta y pantalón talle 10', importe: '25000.00', pagado: '5000.00', saldo: '20000.00', estado: 'vigente', anulacion: null,
  pagos: [{ id: '1', fecha: '2027-03-06', formaDePago: 'Transferencia', importe: '5000.00' }],
};
const pagina = (...datos: object[]) => ({ datos, pagina: 0, tamano: 50, total: datos.length });
const RESPUESTAS: Record<string, object> = {
  '/csrf': { token: 't' },
  '/categorias': { categorias: [{ categoria: 2014, activos: 12 }] },
  '/eventos': pagina(EVENTO, { ...EVENTO, id: '2', nombre: 'Clínica', precio: '0.00', anotados: 0 }),
  '/eventos/1': EVENTO,
  '/eventos/1/inscripciones': pagina(INSCRIPCION, { ...INSCRIPCION, id: '8', pagado: '0.00', saldo: '0.00', estado: 'anulada', anulacion: ANULACION }),
  '/alumnos': pagina({ ...LUCAS, dni: '50555555', categoria: 2014, estado: 'activo', tutores: [] }),
  '/pedidos-indumentaria': pagina(PEDIDO, { ...PEDIDO, id: '4', estado: 'anulado', saldo: '0.00', anulacion: ANULACION }),
  '/pedidos-indumentaria/3': PEDIDO,
};

async function abrir(page: Page, ruta: string, sesion = 'admin') {
  await page.addInitScript((s) => localStorage.setItem('sesion-simulada', s), sesion);
  await page.route('**/api/v1/**', async (r) => {
    const camino = new URL(r.request().url()).pathname.replace('/api/v1', '');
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
  ['/eventos', 'admin', '2 eventos'],
  ['/eventos', 'soporte', '2 eventos'],
  ['/eventos/1', 'admin', '2 participantes'],
  ['/eventos/1', 'soporte', '2 participantes'],
  ['/indumentaria', 'admin', '2 pedidos'],
  ['/indumentaria/3', 'admin', 'Transferencia'],
] as const) {
  test(`${ruta} (${sesion}) es accesible y entra en un celular`, async ({ page }) => {
    await abrir(page, ruta, sesion);
    await expect(page.getByText(texto)).toBeVisible();
    await expect(page.locator('.esqueleto')).toHaveCount(0);
    await revisar(page);
  });
}

for (const [ruta, boton, titulo] of [
  ['/eventos', 'Nuevo evento', 'Nuevo evento'],
  ['/eventos/1', 'Modificar el evento', 'Modificar el evento'],
  ['/eventos/1', 'Anotar alumno', 'Anotar alumno'],
  ['/eventos/1', 'Anular la inscripción de Lucas Maximiliano De la Prueba Larga', '¿Anular la inscripción de Lucas Maximiliano De la Prueba Larga?'],
  ['/indumentaria', 'Nuevo pedido', 'Nuevo pedido'],
  ['/indumentaria/3', 'Anular el pedido', '¿Anular el pedido de Lucas Maximiliano De la Prueba Larga?'],
] as const) {
  test(`el diálogo "${titulo}" es accesible, entra en un celular y devuelve el foco`, async ({ page }) => {
    await abrir(page, ruta);
    // Con el teclado: en un celular, el simulador de sesión del entorno de desarrollo puede quedar encima del botón.
    await page.getByRole('button', { name: boton, exact: true }).press('Enter');
    await expect(page.getByRole('dialog', { name: titulo })).toBeVisible();
    await revisar(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: boton, exact: true })).toBeFocused();
  });
}

test('en el pedido nuevo, al elegir el alumno el foco sigue en la fecha', async ({ page }) => {
  await abrir(page, '/indumentaria');
  await page.getByRole('button', { name: 'Nuevo pedido' }).press('Enter');
  await page.getByLabel('Buscar alumno').fill('luc');
  await page.getByRole('button', { name: 'Elegir a Lucas Maximiliano De la Prueba Larga' }).press('Enter');
  await expect(page.getByLabel('Fecha del pedido')).toBeFocused();
  await revisar(page);
});

for (const [ruta, opcion] of [['/eventos/1', 'Eventos'], ['/indumentaria/3', 'Indumentaria']] as const) {
  test(`en computadora, adentro de ${ruta} el menú sigue marcado`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await abrir(page, ruta);
    await expect(page.getByRole('link', { name: opcion, exact: true })).toHaveAttribute('aria-current', 'page');
  });
}
