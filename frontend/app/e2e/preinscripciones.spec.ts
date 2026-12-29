import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Preinscripciones (#63, #64): accesibles y sin desplazamiento horizontal en un celular; en escritorio, la lista y el detalle a la par. La API se simula. */
const RESUMEN = { id: '7', estado: 'pendiente', recibidaEn: '2026-12-31T15:00:00Z', alumno: { nombre: 'Sofía Maximiliana', apellido: 'Fernández de la Prueba', categoria: 2015 }, alumnoId: null, resuelta: null };
const TUTOR = { dni: '30123456', nombre: 'Elena', apellido: 'Inventada', parentesco: 'Madre', telefono: '1155550101', mail: 'elena.con.un.mail.bastante.largo@correo-demo.test', telefonoEmergencia: null };
const RESPUESTAS: Record<string, object> = {
  '/csrf': { token: 't' },
  '/preinscripciones': { datos: [RESUMEN, { ...RESUMEN, id: '8', alumno: { nombre: 'Bruno', apellido: 'Prueba', categoria: 2014 } }], pagina: 0, tamano: 1, total: 2, pendientes: 2 },
  '/preinscripciones/planilla': { enlace: 'https://docs.google.com/spreadsheets/d/abc', cuenta: 'lectura-de-planillas@sportgestor-produccion.iam.gserviceaccount.com' },
  '/preinscripciones/importacion': { importadas: 1, conProblemas: [{ fila: 4, alumno: 'Mía Muestra', problemas: ['DNI del alumno: el DNI tiene 7 u 8 números.', 'Domicilio del alumno: falta completar este dato.'] }] },
  '/preinscripciones/7': {
    ...RESUMEN,
    datos: {
      alumno: { dni: '55123456', ...RESUMEN.alumno, categoria: undefined, fechaNacimiento: '2015-08-19', domicilio: 'Calle Falsa 123', escuelaAsiste: null },
      salud: { alergias: 'Penicilina', condicionesMedicas: null },
      tutores: [TUTOR, { ...TUTOR, dni: '29000111', nombre: 'Raúl', parentesco: 'Padre' }],
    },
  },
  '/preinscripciones/7/duplicados': {
    alumno: { id: '1', nombre: 'Tomás', apellido: 'Ejemplo', estado: 'baja', deuda: '15000.00' },
    tutores: [{ dni: '30123456', nombre: 'Rosa', apellido: 'Vecina', enLaEscuela: false }],
    pendientes: [{ id: '8', nombre: 'Bruno', apellido: 'Prueba', recibidaEn: '2026-12-30T15:00:00Z' }],
  },
};

async function abrir(page: Page, ruta: string) {
  await page.addInitScript(() => localStorage.setItem('sesion-simulada', 'admin'));
  await page.route('**/api/v1/**', (r) => {
    const respuesta = RESPUESTAS[new URL(r.request().url()).pathname.replace('/api/v1', '')];
    return respuesta ? r.fulfill({ json: respuesta }) : r.fulfill({ status: 404, json: {} });
  });
  await page.goto(ruta);
  // El simulador de sesión, que existe solo en desarrollo, tapa los botones del final en un celular.
  await page.addStyleTag({ content: '.simulador { display: none }' });
}

async function revisar(page: Page) {
  await expect(page.locator('.esqueleto')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

const lista = (page: Page) => page.getByRole('region', { name: 'Listado' });

test('en un celular se ve la lista o el detalle, y se puede volver', async ({ page }) => {
  await abrir(page, '/preinscripciones');
  await page.getByRole('button', { name: 'Importar respuestas nuevas' }).click();
  await expect(page.getByText('Entró 1 preinscripción nueva.')).toBeVisible();
  await revisar(page);
  await page.getByRole('link', { name: /Sofía Maximiliana/ }).click();
  await expect(page.getByText(/Ya hay un alumno con ese DNI/)).toBeVisible();
  await expect(lista(page)).toBeHidden();
  await revisar(page);
  await page.getByRole('button', { name: 'Corregir datos' }).click();
  await page.getByRole('group', { name: 'Tutor 2' }).getByLabel('DNI').fill('1');
  await page.getByRole('button', { name: 'Guardar correcciones' }).click();
  await expect(page.getByRole('group', { name: 'Tutor 2' }).getByLabel('DNI')).toBeFocused();
  await revisar(page);
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('button', { name: 'Aprobar y reactivar' })).toBeEnabled();
  await page.getByRole('button', { name: 'Rechazar' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await revisar(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('link', { name: 'Volver al listado' }).click();
  await expect(lista(page)).toBeVisible();
});

test('la planilla del formulario entra en un celular', async ({ page }) => {
  await abrir(page, '/preinscripciones/planilla');
  await expect(page.getByLabel('Enlace de la planilla')).toBeVisible();
  await revisar(page);
});

test('en escritorio, la lista y el detalle van a la par', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await abrir(page, '/preinscripciones/7');
  const detalle = page.getByRole('region', { name: 'Preinscripción elegida' });
  await expect(detalle).toBeVisible();
  await expect(lista(page).getByRole('link', { name: /Sofía Maximiliana/ })).toHaveAttribute('aria-current', 'page');
  const [izquierda, derecha] = [await lista(page).boundingBox(), await detalle.boundingBox()];
  expect(derecha!.x).toBeGreaterThan(izquierda!.x + izquierda!.width);
  expect(Math.abs(derecha!.y - izquierda!.y)).toBeLessThan(2);
  await revisar(page);
});
