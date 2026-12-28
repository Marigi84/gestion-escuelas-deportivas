import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnlaceAlApto } from '../../src/alumnos/salud.esquemas.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { DepositoDePrueba } from './deposito-de-prueba.js';
import { Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #61 (CU-06, RN-26, RNF-10) y casos PR-SAL-01, 02 y 04, PR-ARC-01 a 05 y PR-SOP-03.
const PDF = Buffer.from('%PDF-1.7 contenido');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('contenido')]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('contenido')]);
const SALUD = '/alumnos/1/salud';
const APTO = `${SALUD}/apto-medico`;
const DATOS = { alergias: 'Penicilina', condicionesMedicas: 'Asma leve' };
const VACIA = { alergias: null, condicionesMedicas: null, tieneAptoMedico: false };

describe('datos de salud del alumno (#61)', () => {
  let prueba: AplicacionDePrueba;
  let admin: Navegador;
  let ajeno: string;
  const deposito = new DepositoDePrueba();

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar({ archivos: await deposito.iniciar() });
    ajeno = (
      await prueba.dueno.query<{ id: string }>(`
        insert into escuela (nombre, codigo, estado, fecha_alta) values ('Otra', 'otra', 'activa', '2026-01-01');
        insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio) values (2, '50999999', 'Pablo', 'Ajeno', '2015-01-01', 'Calle 1');
        insert into datos_salud (alumno_id, escuela_id, alergias, apto_medico_ruta) select id, 2, 'Maní', 'privados/escuela-2/ajeno.pdf' from alumno where escuela_id = 2;`)
        .then(() => prueba.dueno.query<{ id: string }>('select id::text as id from alumno where escuela_id = 2'))
    ).rows[0]?.id ?? '';
    admin = new Navegador(prueba.app);
    expect((await admin.ingresar()).status).toBe(201);
  });
  afterAll(() => Promise.all([prueba?.detener(), deposito.detener()]));

  beforeEach(async () => {
    deposito.archivos.clear();
    deposito.falla = null;
    deposito.adelanto = 0;
    await prueba.dueno.query('delete from datos_salud where escuela_id = 1; delete from auditoria');
  });

  const acciones = async (): Promise<string[]> => (await prueba.acciones('alumno', '1')).map((a) => a.accion);
  const enlace = async (): Promise<string> => ((await admin.pedir('get', APTO)).body as EnlaceAlApto).enlace;

  it('se guardan, se corrigen y se borran, y la auditoría no guarda el contenido', async () => {
    const vacia = await admin.pedir('get', SALUD);
    expect(vacia.body).toEqual(VACIA);
    expect(vacia.headers['cache-control']).toBe('no-store');
    expect((await admin.pedir('put', SALUD, { ...DATOS, alergias: '  Penicilina ' })).body).toEqual({ ...DATOS, tieneAptoMedico: false });
    expect((await admin.pedir('put', SALUD, DATOS)).status).toBe(200); // Sin cambios: no se registra otra vez.
    expect((await admin.pedir('get', SALUD)).body).toMatchObject(DATOS);
    expect((await admin.pedir('put', SALUD, { alergias: null, condicionesMedicas: null })).body).toEqual(VACIA);
    expect(await acciones()).toEqual(['modificar_salud', 'modificar_salud']);
    expect((await prueba.dueno.query('select 1 from auditoria where detalle is not null')).rowCount).toBe(0);
    expect((await admin.pedir('put', SALUD, { ...DATOS, alergias: 'a'.repeat(1001) })).status).toBe(400);
  });

  it('no aparecen en ningún otro lugar', async () => {
    await admin.pedir('put', SALUD, DATOS);
    await admin.subir(APTO, PDF, 'apto.pdf');
    for (const ruta of ['/alumnos', '/alumnos?texto=penicilina', '/alumnos/1', '/copia-escuela', '/tutores', '/categorias']) {
      expect(JSON.stringify((await admin.pedir('get', ruta)).body), ruta).not.toMatch(/penicilina|asma|apto|salud|alergia/i);
    }
  });

  it.each([['apto.pdf', PDF, 'application/pdf'], ['apto.jpg', JPG, 'image/jpeg'], ['apto.png', PNG, 'image/png']])('el apto médico %s se sube, se ve con un enlace y se borra', async (nombre, contenido, tipo) => {
    expect((await admin.subir(APTO, contenido, nombre)).body).toEqual({ ...VACIA, tieneAptoMedico: true });
    const [[ruta, guardado] = []] = deposito.archivos;
    expect(ruta).toMatch(/^privados\/escuela-1\/alumno-1\/[\w-]+\.\w{3}$/);
    expect(guardado).toEqual({ contenido, tipo });
    const respuesta = await fetch(await enlace());
    expect(Buffer.from(await respuesta.arrayBuffer())).toEqual(contenido);
    expect((await admin.pedir('delete', APTO)).body).toEqual(VACIA);
    expect(deposito.archivos.size).toBe(0);
    expect((await admin.pedir('get', APTO)).status).toBe(404);
    expect((await admin.pedir('delete', APTO)).status).toBe(404);
    expect(await acciones()).toEqual(['cargar_apto_medico', 'borrar_apto_medico']);
  });

  it('el enlace deja de servir a los 5 minutos', async () => {
    await admin.subir(APTO, PDF, 'apto.pdf');
    const direccion = await enlace();
    expect(new URL(direccion).searchParams.get('X-Amz-Expires')).toBe('300');
    deposito.adelanto = 4 * 60_000;
    expect((await fetch(direccion)).status).toBe(200);
    deposito.adelanto = 6 * 60_000;
    expect((await fetch(direccion)).status).toBe(403);
  });

  it('acepta 4 MB justos y rechaza uno más grande, sin tocar el que estaba', async () => {
    expect((await admin.subir(APTO, Buffer.concat([PDF, randomBytes(4 * 1024 * 1024 - PDF.length)]), 'apto.pdf')).status).toBe(200);
    const antes = [...deposito.archivos.keys()];
    const grande = await admin.subir(APTO, Buffer.concat([PDF, Buffer.alloc(4 * 1024 * 1024 + 1 - PDF.length)]), 'apto.pdf');
    expect(grande.status).toBe(413);
    expect(grande.body).toMatchObject({ detail: 'El apto médico pesa más de 4 MB. Elegí un archivo más chico.' });
    expect([...deposito.archivos.keys()]).toEqual(antes);
  });

  it.each(['GIF89a', 'PK\u0003\u0004', 'MZ ejecutable', 'texto', ''])('rechaza otro tipo aunque se llame .pdf: %j', async (contenido) => {
    const respuesta = await admin.subir(APTO, Buffer.from(contenido), 'apto.pdf');
    expect(respuesta.status).toBe(400);
    expect(respuesta.body).toMatchObject({ detail: 'El apto médico tiene que ser un PDF o una imagen JPG o PNG.' });
    expect(deposito.archivos.size).toBe(0);
  });

  it('al reemplazarlo se borra el anterior; si algo falla, sigue el que estaba', async () => {
    await admin.subir(APTO, PDF, 'uno.pdf');
    await admin.subir(APTO, JPG, 'dos.jpg');
    expect([...deposito.archivos.values()].map(({ tipo }) => tipo)).toEqual(['image/jpeg']);
    deposito.falla = 'PUT';
    expect((await admin.subir(APTO, PDF, 'tres.pdf')).status).toBe(500);
    deposito.falla = 'DELETE';
    expect((await admin.pedir('delete', APTO)).status).toBe(500);
    deposito.falla = null;
    expect((await admin.pedir('get', SALUD)).body).toMatchObject({ tieneAptoMedico: true });
    expect((await fetch(await enlace())).status).toBe(200);
  });

  it('los de otra escuela responden 404 y no cambian', async () => {
    const otro = `/alumnos/${ajeno}/salud`;
    const respuestas = [
      await admin.pedir('get', otro),
      await admin.pedir('put', otro, DATOS),
      await admin.subir(`${otro}/apto-medico`, PDF, 'apto.pdf'),
      await admin.pedir('get', `${otro}/apto-medico`),
      await admin.pedir('delete', `${otro}/apto-medico`),
    ];
    expect(respuestas.map(({ status }) => status)).toEqual([404, 404, 404, 404, 404]);
    expect(deposito.archivos.size).toBe(0);
    expect((await prueba.dueno.query('select alergias, apto_medico_ruta from datos_salud where escuela_id = 2')).rows).toEqual([{ alergias: 'Maní', apto_medico_ruta: 'privados/escuela-2/ajeno.pdf' }]);
  });

  it('en modo soporte se rechaza hasta la consulta (RNF-10)', async () => {
    await admin.pedir('put', SALUD, DATOS);
    await admin.subir(APTO, PDF, 'apto.pdf');
    const soporte = new Navegador(prueba.app);
    await soporte.ingresar(SUPERADMIN_DE_PRUEBA);
    expect((await soporte.pedir('get', SALUD)).status).toBe(403);
    await soporte.pedir('post', '/plataforma/escuelas/1/soporte');
    expect((await soporte.pedir('get', '/alumnos/1')).status).toBe(200);
    for (const ruta of [SALUD, APTO]) expect((await soporte.pedir('get', ruta)).body).toMatchObject({ status: 403, codigo: 'RN-26' });
    expect((await soporte.pedir('put', SALUD, DATOS)).status).toBe(403);
    expect((await soporte.pedir('delete', APTO)).status).toBe(403);
    expect(deposito.archivos.size).toBe(1);
    expect((await new Navegador(prueba.app).pedir('get', SALUD)).status).toBe(401);
  });
});
