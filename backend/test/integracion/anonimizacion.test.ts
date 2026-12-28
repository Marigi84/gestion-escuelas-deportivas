import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { DepositoDePrueba } from './deposito-de-prueba.js';
import { Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #57 (CU-25, RN-42). Qué datos cambia la base se prueba en db/pruebas/pruebas-anonimizacion.sql.
const CLAVE = 'clave-de-las-tareas-para-las-pruebas';

describe('anonimización de escuelas (#57)', () => {
  let prueba: AplicacionDePrueba;
  const deposito = new DepositoDePrueba();

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar({ archivos: await deposito.iniciar(), claveDeTareas: CLAVE });
  });
  afterAll(() => Promise.all([prueba?.detener(), deposito.detener()]));

  /** Diez escuelas más: la 11 comparte el principio del nombre de su carpeta con la 1. Cada una, con un alumno y sus archivos. */
  beforeEach(async () => {
    deposito.archivos.clear();
    deposito.falla = null;
    await prueba.dueno.query(`
      delete from auditoria; delete from datos_salud where escuela_id > 1; delete from alumno where escuela_id > 1; delete from escuela where id > 1;
      insert into escuela (id, nombre, codigo, estado, fecha_alta, fecha_baja) overriding system value values
        (11, 'Vencida', 'vencida', 'baja', '2020-01-01', (now() at time zone 'America/Argentina/Buenos_Aires')::date - interval '7 months'),
        (12, 'Todavía no', 'todavia-no', 'baja', '2020-01-01', (now() at time zone 'America/Argentina/Buenos_Aires')::date - interval '6 months' + interval '5 days'),
        (110, 'Activa', 'activa', 'activa', '2020-01-01', null);
      insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio)
        select id, '50' || lpad(id::text, 6, '0'), 'Pablo', 'Ejemplo', '2015-06-01', 'Calle 1' from escuela where id > 1;
      insert into datos_salud (alumno_id, escuela_id, alergias, apto_medico_ruta)
        select id, escuela_id, 'Maní', 'privados/escuela-' || escuela_id || '/alumno-1/a.pdf' from alumno where escuela_id > 1;`);
    for (const id of [11, 12, 110]) {
      for (const nombre of ['a', 'b', 'c', 'd', 'e']) deposito.archivos.set(`privados/escuela-${id}/alumno-1/${nombre}.pdf`, { contenido: Buffer.from('%PDF-'), tipo: 'application/pdf' });
    }
  });

  const correr = (autorizacion: string | null = `Bearer ${CLAVE}`): request.Test => {
    const pedido = request(prueba.app.getHttpServer()).post('/api/v1/tareas/anonimizacion');
    return autorizacion === null ? pedido : pedido.set('Authorization', autorizacion);
  };
  const nombres = async (): Promise<Record<string, string>> =>
    Object.fromEntries((await prueba.dueno.query<{ escuela_id: string; nombre: string }>('select escuela_id, nombre from alumno where escuela_id > 1')).rows.map((a) => [a.escuela_id, a.nombre]));
  const carpetas = (): string[] => [...new Set([...deposito.archivos.keys()].map((ruta) => ruta.split('/')[1] ?? ''))];

  it('a los 6 meses borra los archivos y anonimiza los datos, una sola vez y sin tocar a las demás', async () => {
    const respuesta = await correr();
    expect([respuesta.status, respuesta.body]).toEqual([200, { anonimizadas: 1, fallidas: 0 }]);
    expect(await nombres()).toEqual({ 11: 'Anonimizado', 12: 'Pablo', 110: 'Pablo' });
    expect(carpetas()).toEqual(['escuela-12', 'escuela-110']);
    expect((await correr()).body).toEqual({ anonimizadas: 0, fallidas: 0 });

    const plataforma = new Navegador(prueba.app);
    await plataforma.ingresar(SUPERADMIN_DE_PRUEBA);
    expect((await plataforma.pedir('get', '/plataforma/escuelas/11')).body).toMatchObject({ puedeReactivarse: false, fechaAnonimizacion: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) as string });
    expect((await plataforma.pedir('get', '/plataforma/escuelas/12')).body).toMatchObject({ puedeReactivarse: true, fechaAnonimizacion: null });
  });

  it.each(['GET', 'DELETE'])('si falla el almacenamiento (%s) no se anonimiza, y al día siguiente se reintenta', async (metodo) => {
    deposito.falla = metodo;
    expect((await correr()).body).toEqual({ anonimizadas: 0, fallidas: 1 });
    expect(await nombres()).toMatchObject({ 11: 'Pablo' });
    deposito.falla = null;
    expect((await correr()).body).toEqual({ anonimizadas: 1, fallidas: 0 });
    expect(carpetas()).not.toContain('escuela-11');
  });

  it.each([null, 'Bearer ', 'Bearer otra-clave', CLAVE])('sin la clave se rechaza: %j', async (autorizacion) => {
    expect((await correr(autorizacion)).status).toBe(401);
    expect(await nombres()).toMatchObject({ 11: 'Pablo' });
  });

  it('una sesión de superadministrador no alcanza', async () => {
    const plataforma = new Navegador(prueba.app);
    await plataforma.ingresar(SUPERADMIN_DE_PRUEBA);
    expect((await plataforma.pedir('post', '/tareas/anonimizacion')).status).toBe(401);
  });
});

describe('sin la clave configurada', () => {
  it('se rechazan todas las tareas', async () => {
    const prueba = await AplicacionDePrueba.levantar();
    try {
      for (const autorizacion of ['Bearer ', 'Bearer undefined']) {
        expect((await request(prueba.app.getHttpServer()).post('/api/v1/tareas/anonimizacion').set('Authorization', autorizacion)).status).toBe(401);
      }
    } finally {
      await prueba.detener();
    }
  });
});
