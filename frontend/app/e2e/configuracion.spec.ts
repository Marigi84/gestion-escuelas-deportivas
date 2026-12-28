import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Pantallas de #51 a #56 en un celular: sin faltas de accesibilidad ni desplazamiento horizontal. La API se simula. */
const ESCUELA = {
  codigo: 'rojas-fc', nombre: 'Rojas FC', telefono: null, mail: null, direccion: null, colorPrimario: '#3D982C', colorSecundario: null, escudo: null,
  diaVencimiento: 10, descuentoHermanos: 10, recargos: [{ porcentaje: 10, dia: null }, { porcentaje: 5, dia: 20 }],
};
const CLUB = {
  id: '7', codigo: 'club-vecino', nombre: 'Club Vecino', estado: 'baja', fechaAlta: '2026-12-24', fechaBaja: '2026-12-24', fechaLimite: '2027-06-24',
  telefono: null, mail: null, direccion: null, puedeReactivarse: true, fechaAnonimizacion: null,
};
const persona = { apellido: 'Ejemplo', fechaAlta: '2026-12-24', invitacionVencida: false };
const ADMINISTRADORES = {
  administradores: [
    { ...persona, id: '2', nombre: 'Ana', mail: 'ana@club.test', estado: 'activo' },
    { ...persona, id: '3', nombre: 'Bruno', mail: 'bruno.con.un.mail.bastante.largo@club-vecino.test', estado: 'invitado', invitacionVencida: true },
    { ...persona, id: '4', nombre: 'Carla', mail: 'carla@club.test', estado: 'baja' },
  ],
};
const RESPUESTAS: Record<string, object> = {
  '/csrf': { token: 't' },
  '/escuela': ESCUELA,
  '/formas-pago': { formasPago: [{ id: 1, nombre: 'Efectivo', habilitada: true }, { id: 2, nombre: 'Mercado Pago', habilitada: false }] },
  '/disciplinas': { disciplinas: [{ id: 1, nombre: 'Fútbol', ofrecida: true }, { id: 2, nombre: 'Gimnasia artística', ofrecida: false }] },
  '/plataforma/escuelas': { datos: [CLUB, { ...CLUB, id: '8', nombre: 'Rojas FC', estado: 'activa', fechaBaja: null, fechaLimite: null }], pagina: 0, tamano: 1, total: 2 },
  '/plataforma/escuelas/7': CLUB,
  '/administradores': ADMINISTRADORES,
  '/plataforma/escuelas/7/administradores': ADMINISTRADORES,
  '/plataforma/accesos-soporte': {
    datos: [
      { id: '2', usuario: 'Superadministración de prueba', escuela: 'Rojas FC', inicio: '2026-12-26T14:00:00.000Z', fin: null },
      { id: '1', usuario: 'Superadministración de prueba', escuela: 'Club Vecino', inicio: '2026-12-24T14:00:00.000Z', fin: '2026-12-24T14:20:00.000Z' },
    ],
    pagina: 0, tamano: 50, total: 2,
  },
  '/publico/registro': { abierto: true },
};

async function abrir(page: Page, sesion: string, ruta: string) {
  await page.addInitScript((s) => localStorage.setItem('sesion-simulada', s), sesion);
  await page.route('**/api/v1/**', (r) => {
    const respuesta = RESPUESTAS[new URL(r.request().url()).pathname.replace('/api/v1', '')];
    return respuesta ? r.fulfill({ json: respuesta }) : r.fulfill({ status: 404, json: {} });
  });
  await page.goto(ruta);
}

async function revisar(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('.simulador').analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

for (const [sesion, ruta, titulo] of [
  ['admin', '/configuracion', 'Datos y colores'],
  ['admin', '/configuracion/cobro', 'Formas de pago'],
  ['admin', '/configuracion/disciplinas', 'Disciplinas que ofrece la escuela'],
  ['admin', '/administradores', 'Administradores'],
  ['soporte', '/', 'Inicio'],
  ['soporte', '/configuracion/cobro', 'Formas de pago'],
  ['superadmin', '/plataforma', 'Escuelas'],
  ['superadmin', '/plataforma/accesos-soporte', 'Accesos en modo soporte'],
  ['sin-sesion', '/registro', 'Tus datos'],
  ['superadmin', '/plataforma/escuelas/7', 'Datos de la escuela'],
] as const) {
  test(`${ruta} (${sesion}) es accesible y entra en un celular`, async ({ page }) => {
    await abrir(page, sesion, ruta);
    await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
    await expect(page.locator('.esqueleto')).toHaveCount(0);
    await revisar(page);
  });
}

test('las pestañas de la configuración se recorren y el menú sigue marcado', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, 'admin', '/configuracion');
  await page.getByRole('navigation', { name: 'Secciones de la configuración' }).getByRole('link', { name: 'Cobro' }).click();
  await expect(page).toHaveURL(/\/configuracion\/cobro$/);
  await expect(page.getByLabel('Día del segundo recargo')).toHaveValue('20');
  await expect(page.getByRole('navigation', { name: 'Menú de administración' }).getByRole('link', { name: 'Escuela', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('nueva escuela: el diálogo es accesible y el foco va al primer error', async ({ page }) => {
  await abrir(page, 'superadmin', '/plataforma');
  await page.getByRole('button', { name: 'Nueva escuela' }).click();
  await page.getByRole('button', { name: 'Crear escuela' }).click();
  await expect(page.getByLabel('Nombre de la escuela')).toBeFocused();
  await revisar(page);
});

test('modo soporte: el aviso queda a la vista al bajar y la configuración no se puede tocar', async ({ page }) => {
  await abrir(page, 'soporte', '/configuracion/cobro');
  await expect(page.getByLabel('Efectivo')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Guardar reglas' })).toBeHidden();
  await page.getByLabel('Mercado Pago').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByRole('button', { name: 'Salir del modo soporte' })).toBeInViewport();
});

test('nuevo administrador: el diálogo es accesible y el foco va al primer error', async ({ page }) => {
  await abrir(page, 'admin', '/administradores');
  await page.getByRole('button', { name: 'Nuevo administrador' }).click();
  await page.getByRole('button', { name: 'Enviar invitación', exact: true }).click();
  await expect(page.getByLabel('Nombre', { exact: true })).toBeFocused();
  await revisar(page);
});
