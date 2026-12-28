import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Alumnos y tutores (#58, #62) en un celular: sin faltas de accesibilidad ni desplazamiento horizontal. La API se simula. */
const LAURA = { id: '1', nombre: 'Laura', apellido: 'Ejemplo' };
const TOMAS = { id: '1', nombre: 'Tomás', apellido: 'Ejemplo', dni: '50111111', categoria: 2015, estado: 'activo', tutores: [LAURA] };
const LUCAS = { id: '5', nombre: 'Lucas Maximiliano', apellido: 'Fernández de la Prueba', dni: '50555555', categoria: 2014, estado: 'baja', tutores: [] };
const contacto = { telefono: '011 5555-0101', mail: 'laura.con.un.mail.bastante.largo@correo-demo.test' };
const RESPUESTAS: Record<string, object> = {
  '/csrf': { token: 't' },
  '/categorias': { categorias: [{ categoria: 2014, activos: 0 }, { categoria: 2015, activos: 1 }] },
  '/alumnos': { datos: [TOMAS, LUCAS], pagina: 0, tamano: 1, total: 2 },
  '/alumnos/1': {
    ...TOMAS, fechaNacimiento: '2015-04-12', domicilio: 'Calle Falsa 123', escuelaAsiste: null, observaciones: null,
    tutores: [{ ...LAURA, ...contacto, parentesco: 'Madre' }, { id: '2', nombre: 'Martín', apellido: 'Muestra', parentesco: 'Padre', telefono: '011 5555-0202', mail: null }],
    hermanos: [LUCAS],
    permanencias: [{ fechaAlta: '2026-03-01', fechaBaja: null, motivoBaja: null }, { fechaAlta: '2025-03-01', fechaBaja: '2025-12-01', motivoBaja: 'Se mudó por un año a otra ciudad' }],
    deuda: { total: '27000.00', aFavor: '0.00' },
  },
  '/alumnos/1/salud': { alergias: 'Penicilina', condicionesMedicas: null, tieneAptoMedico: true },
  '/alumnos/1/salud/apto-medico': { alergias: 'Penicilina', condicionesMedicas: null, tieneAptoMedico: true },
  '/alumnos/busqueda-por-dni': { alumno: null },
  '/tutores': { datos: [{ ...LAURA, ...contacto, dni: '20111111', alumnos: [TOMAS, LUCAS] }], pagina: 0, tamano: 50, total: 1 },
  '/tutores/1': { ...LAURA, ...contacto, dni: '20111111', telefonoEmergencia: null, alumnos: [{ ...TOMAS, parentesco: 'Madre' }] },
  '/tutores/busqueda-por-dni': { tutor: { nombre: 'Rosa', apellido: 'Vecina', enLaEscuela: false } },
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
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

for (const [ruta, titulo] of [
  ['/alumnos', 'Alumnos'],
  ['/alumnos/1', 'Tomás Ejemplo'],
  ['/alumnos/1/familia', 'Hermanos en la escuela'],
  ['/alumnos/1/salud', 'Apto médico'],
  ['/alumnos/1/permanencias', 'Permanencias'],
  ['/alumnos/nuevo', 'Datos del alumno'],
  ['/tutores', 'Tutores'],
  ['/tutores/1', 'Laura Ejemplo'],
] as const) {
  test(`${ruta} es accesible y entra en un celular`, async ({ page }) => {
    await abrir(page, ruta);
    await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
    await expect(page.locator('.esqueleto')).toHaveCount(0);
    await revisar(page);
  });
}

test('agregar un tutor: el foco va al DNI con error y la confirmación dice quién es', async ({ page }) => {
  await abrir(page, '/alumnos/1/familia');
  await page.getByRole('button', { name: 'Agregar tutor' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByLabel('DNI del tutor')).toBeFocused();
  await page.getByLabel('DNI del tutor').fill('20.777.777');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByText('Rosa Vecina')).toBeVisible();
  await revisar(page);
});

test('agregar un hermano: los resultados entran en el diálogo', async ({ page }) => {
  await abrir(page, '/alumnos/1/familia');
  await page.getByRole('button', { name: 'Agregar hermano' }).click();
  await expect(page.getByText('No encontramos otros alumnos')).toBeVisible();
  await revisar(page);
});

test('alta: cada paso es accesible, con el foco en su título', async ({ page }) => {
  await abrir(page, '/alumnos/nuevo');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByLabel('DNI')).toBeFocused();
  await page.getByLabel('DNI').fill('51234567');
  await page.getByLabel('Nombre').fill('Nico');
  await page.getByLabel('Apellido').fill('Nuevo');
  await page.getByLabel('Fecha de nacimiento').fill('2016-06-01');
  await page.getByLabel('Domicilio').fill('Calle 1');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Tutores' })).toBeFocused();
  await page.getByRole('button', { name: 'Agregar tutor' }).click();
  const dialogo = page.getByRole('dialog');
  await dialogo.getByLabel('DNI del tutor').fill('20777777');
  await dialogo.getByRole('button', { name: 'Continuar' }).click();
  await dialogo.getByLabel('Parentesco').fill('Tía');
  await dialogo.getByRole('button', { name: 'Sí, agregar' }).click();
  await expect(page.getByText('Rosa Vecina, Tía')).toBeVisible();
  await revisar(page);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Hermanos en la escuela' })).toBeFocused();
  await revisar(page);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Datos de salud' })).toBeFocused();
  await revisar(page);
});

test('una foto grande del apto médico se achica antes de subirla', async ({ page }) => {
  // Se mira el archivo en la página y no en el pedido: WebKit no entrega los archivos de un formulario a la prueba.
  await page.addInitScript(() => {
    const agregar = FormData.prototype.append as (nombre: string, valor: File) => void;
    FormData.prototype.append = function (this: FormData, nombre: string, valor: File) {
      (window as unknown as { subido: File }).subido = valor;
      agregar.call(this, nombre, valor);
    } as typeof FormData.prototype.append;
  });
  await abrir(page, '/alumnos/1/salud');
  // Una foto con ruido, que casi no se comprime: pesa varios MB, como la de un celular.
  const foto = await page.evaluate(() => {
    const lienzo = document.createElement('canvas');
    [lienzo.width, lienzo.height] = [3000, 1500];
    const dibujo = lienzo.getContext('2d')!;
    const imagen = dibujo.createImageData(lienzo.width, lienzo.height);
    for (let i = 0; i < imagen.data.length; i += 1) imagen.data[i] = i % 4 === 3 ? 255 : (i * 7919) % 251;
    dibujo.putImageData(imagen, 0, 0);
    return lienzo.toDataURL('image/jpeg', 1).split(',')[1]!;
  });
  const original = Buffer.from(foto, 'base64');
  expect(original.length).toBeGreaterThan(1024 * 1024);
  await page.getByLabel('Archivo del apto médico').setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: original });
  await expect(page.getByText('El apto médico quedó guardado.')).toBeVisible();
  const subido = await page.evaluate(async () => {
    const { subido: archivo } = window as unknown as { subido: File };
    const { width, height } = await createImageBitmap(archivo);
    return { tipo: archivo.type, peso: archivo.size, width, height };
  });
  expect(subido).toMatchObject({ tipo: 'image/jpeg', width: 2000, height: 1000 });
  expect(subido.peso).toBeLessThan(original.length);
});
