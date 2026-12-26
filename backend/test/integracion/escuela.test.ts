import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { CONFIGURACION } from '../../src/comun/configuracion.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { type BaseDePrueba, levantarBase } from './base-de-prueba.js';
import { DepositoDePrueba } from './deposito-de-prueba.js';
import { Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #53 y #54 (CU-21), con la escuela y el administrador de los datos ficticios.
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('contenido')]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('contenido')]);
const DATOS = {
  nombre: 'Escuela Deportiva Demo',
  telefono: '011 5555-0000',
  mail: 'contacto@escuela-demo.test',
  direccion: 'Av. Siempreviva 742',
  colorPrimario: '#1B5E20',
  colorSecundario: '#FFFFFF',
};
const COBRO = { diaVencimiento: 10, descuentoHermanos: 10, recargos: [{ porcentaje: 10, dia: null }] };

describe('configuración de la escuela (#53 y #54)', () => {
  let base: BaseDePrueba;
  let app: INestApplication<App>;
  let dueno: Client;
  let admin: Navegador;
  const deposito = new DepositoDePrueba();

  beforeAll(async () => {
    const [levantada, archivos] = await Promise.all([levantarBase(), deposito.iniciar()]);
    base = levantada;
    dueno = new Client({ connectionString: base.urlDueno });
    await dueno.connect();
    // Otra escuela, para comprobar que no se toca.
    await dueno.query(`
      insert into escuela (nombre, codigo, estado, fecha_alta) values ('Otra', 'otra', 'activa', '2027-01-01');
      insert into configuracion (escuela_id, dia_vencimiento, descuento_hermanos) values (2, 5, 0);
      insert into configuracion_recargo values (2, 1, 5, null);
      insert into escuela_disciplina values (2, 2);
      insert into escuela_forma_pago values (2, 1);`);
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIGURACION)
      .useValue({ entorno: 'prueba', urlBaseDeDatos: base.urlApp, urlDeLaApp: 'https://app.ejemplo.test', archivos })
      .compile();
    app = modulo.createNestApplication({ logger: false });
    configurarAplicacion(app);
    await app.init();
    admin = new Navegador(app);
    expect((await admin.ingresar()).status).toBe(201);
  });

  afterAll(async () => {
    await app?.close();
    await dueno?.end();
    await Promise.all([base?.contenedor.stop(), deposito.detener()]);
  });

  beforeEach(() => dueno.query('delete from auditoria'));

  const auditoria = async (): Promise<unknown[]> =>
    (await dueno.query('select usuario_id, escuela_id, accion, detalle from auditoria order by id')).rows as unknown[];
  const otraEscuela = async (): Promise<unknown> =>
    (
      await dueno.query(`select c.*, (select json_agg(r) from configuracion_recargo r where r.escuela_id = 2) as recargos,
        (select json_agg(d) from escuela_disciplina d where d.escuela_id = 2) as disciplinas,
        (select json_agg(f) from escuela_forma_pago f where f.escuela_id = 2) as formas from configuracion c where escuela_id = 2`)
    ).rows[0];

  describe('datos y colores', () => {
    it('se guardan, quedan en la auditoría y los devuelve la sesión', async () => {
      const cambios = { ...DATOS, nombre: '  Demo Nueva ', colorPrimario: '#3d982c', telefono: null };
      const respuesta = await admin.pedir('put', '/escuela', cambios);
      expect(respuesta.status).toBe(200);
      const esperada = { ...DATOS, ...COBRO, codigo: 'escuela-demo', escudo: null, nombre: 'Demo Nueva', colorPrimario: '#3D982C', telefono: null };
      expect(respuesta.body).toEqual(esperada);
      expect((await admin.pedir('get', '/escuela')).body).toEqual(esperada);
      expect((await admin.pedir('get', '/sesion')).body).toMatchObject({ escuela: { nombre: 'Demo Nueva', color: '#3D982C' } });
      expect(await auditoria()).toEqual([
        {
          usuario_id: '2',
          escuela_id: '1',
          accion: 'modificar_datos',
          detalle: {
            nombre: { antes: 'Escuela Deportiva Demo', despues: 'Demo Nueva' },
            telefono: { antes: '011 5555-0000', despues: null },
            colorPrimario: { antes: '#1B5E20', despues: '#3D982C' },
          },
        },
      ]);
      expect((await admin.pedir('put', '/escuela', DATOS)).status).toBe(200);
    });

    it('sin cambios no se registra nada', async () => {
      expect((await admin.pedir('put', '/escuela', DATOS)).status).toBe(200);
      expect(await auditoria()).toEqual([]);
    });

    it.each([{ nombre: '  ' }, { colorPrimario: 'verde' }, { mail: 'sin-arroba' }, { telefono: '1'.repeat(31) }, { codigo: 'otro' }])(
      'rechaza datos inválidos: %j',
      async (cambio) => {
        expect((await admin.pedir('put', '/escuela', { ...DATOS, ...cambio })).status).toBe(400);
      },
    );

    it('el superadministrador y quien no ingresó no pueden usarla', async () => {
      const superadmin = new Navegador(app);
      await superadmin.ingresar(SUPERADMIN_DE_PRUEBA);
      expect((await superadmin.pedir('get', '/escuela')).status).toBe(403);
      expect((await new Navegador(app).pedir('get', '/escuela')).status).toBe(401);
    });
  });

  describe('escudo', () => {
    const subir = (contenido: Buffer, nombre = 'escudo.png'): ReturnType<Navegador['subir']> => admin.subir('/escuela/logo', contenido, nombre);
    const ver = (direccion: string): request.Test => request(app.getHttpServer()).get(direccion);

    it('un PNG o JPG se ve sin sesión, y al reemplazarlo se borra el archivo anterior', async () => {
      const primero = await subir(PNG);
      expect(primero.status).toBe(200);
      const { escudo } = primero.body as { escudo: string };
      expect(escudo).toMatch(/^\/api\/v1\/publico\/escudos\/escuela-demo\/[\w-]{43}\.png$/);
      expect((await admin.pedir('get', '/sesion')).body).toMatchObject({ escuela: { escudo } });
      const imagen = await ver(escudo);
      expect(imagen.status).toBe(200);
      expect(imagen.headers).toMatchObject({ 'content-type': 'image/png', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable' });
      expect(imagen.body).toEqual(PNG);

      // La extensión del nombre no importa: es un JPG.
      const segundo = (await subir(JPG, 'escudo.png')).body as { escudo: string };
      expect(segundo.escudo).toMatch(/\.jpg$/);
      expect([...deposito.archivos.values()]).toEqual([{ contenido: JPG, tipo: 'image/jpeg' }]);
      expect((await ver(escudo)).status).toBe(404);
      expect((await ver(segundo.escudo)).headers['content-type']).toBe('image/jpeg');
      expect(await auditoria()).toMatchObject([{ accion: 'cambiar_escudo' }, { accion: 'cambiar_escudo' }]);
    });

    it('acepta 2 MB justos y rechaza uno más grande con un mensaje claro', async () => {
      const completar = (tamano: number): Buffer => Buffer.concat([PNG, Buffer.alloc(tamano - PNG.length)]);
      expect((await subir(completar(2 * 1024 * 1024))).status).toBe(200);
      const grande = await subir(completar(2 * 1024 * 1024 + 1));
      expect(grande.status).toBe(413);
      expect(grande.body).toMatchObject({ title: 'Archivo demasiado grande', detail: 'El escudo pesa más de 2 MB. Elegí una imagen más chica.' });
    });

    it.each(['<svg xmlns="http://www.w3.org/2000/svg"/>', '%PDF-1.7', ''])('rechaza otro tipo aunque se llame .png: %j', async (contenido) => {
      const antes = [...deposito.archivos.keys()];
      const respuesta = await subir(Buffer.from(contenido));
      expect(respuesta.status).toBe(400);
      expect(respuesta.body).toMatchObject({ detail: 'El escudo tiene que ser una imagen JPG o PNG.' });
      expect([...deposito.archivos.keys()]).toEqual(antes);
    });

    it('si el depósito no responde, la escuela sigue con el escudo que tenía', async () => {
      const { escudo } = (await subir(PNG)).body as { escudo: string };
      deposito.falla = 'PUT';
      expect((await subir(JPG)).status).toBe(500);
      deposito.falla = null;
      expect((await admin.pedir('get', '/escuela')).body).toMatchObject({ escudo });
      expect((await ver(escudo)).status).toBe(200);
    });

    it('si no se puede borrar el anterior, el nuevo queda igual', async () => {
      deposito.falla = 'DELETE';
      const respuesta = await subir(JPG);
      deposito.falla = null;
      expect(respuesta.status).toBe(200);
      expect((await admin.pedir('get', '/escuela')).body).toMatchObject(respuesta.body as object);
    });

    it('no entrega otro archivo ni el de otra escuela', async () => {
      const { escudo } = (await subir(PNG)).body as { escudo: string };
      expect((await ver(escudo.replace('escuela-demo', 'otra'))).status).toBe(404);
      expect((await ver(escudo.replace('escuela-demo', 'no-existe'))).status).toBe(404);
      expect((await ver('/api/v1/publico/escudos/escuela-demo/..%2F..%2Fsecreto.png')).status).toBe(404);
    });
  });

  describe('reglas de cobro', () => {
    it('guarda el vencimiento, el descuento y uno o dos recargos', async () => {
      const dos = { diaVencimiento: 12, descuentoHermanos: 12.5, recargos: [{ porcentaje: 10, dia: null }, { porcentaje: 5.25, dia: 20 }] };
      const respuesta = await admin.pedir('put', '/escuela/cobro', dos);
      expect(respuesta.status).toBe(200);
      expect(respuesta.body).toMatchObject(dos);
      expect(await auditoria()).toMatchObject([
        { accion: 'modificar_reglas_de_cobro', detalle: { diaVencimiento: { antes: 10, despues: 12 }, descuentoHermanos: { antes: 10, despues: 12.5 }, recargos: { antes: COBRO.recargos, despues: dos.recargos } } },
      ]);
      expect((await admin.pedir('put', '/escuela/cobro', COBRO)).body).toMatchObject(COBRO);
    });

    it.each([
      { diaVencimiento: 0 },
      { diaVencimiento: 32 },
      { descuentoHermanos: -1 },
      { descuentoHermanos: 100.5 },
      { recargos: [] },
      { recargos: [{ porcentaje: 0, dia: null }] },
      { recargos: [{ porcentaje: 101, dia: null }] },
      { recargos: [{ porcentaje: 10.123, dia: null }] },
      { recargos: [{ porcentaje: 10, dia: 32 }] },
      { recargos: [15, 20, 25].map((dia) => ({ porcentaje: 10, dia })) },
    ])('rechaza valores fuera de rango: %j', async (cambio) => {
      expect((await admin.pedir('put', '/escuela/cobro', { ...COBRO, ...cambio })).status).toBe(400);
      expect(await auditoria()).toEqual([]);
    });

    it.each([
      [[10], 'El recargo tiene que aplicarse después del día de vencimiento.'],
      [[null, null], 'El segundo recargo necesita un día del mes.'],
      [[null, 11], 'El segundo recargo tiene que aplicarse después del primero.'],
      [[20, 20], 'El segundo recargo tiene que aplicarse después del primero.'],
    ])('rechaza recargos fuera de orden (RN-09): %j', async (dias, detail) => {
      const respuesta = await admin.pedir('put', '/escuela/cobro', { ...COBRO, recargos: dias.map((dia) => ({ porcentaje: 10, dia })) });
      expect(respuesta.body).toMatchObject({ status: 422, codigo: 'RN-09', detail });
    });
  });

  describe('disciplinas y formas de pago', () => {
    interface Catalogo { id: number; nombre: string; ofrecida?: boolean; habilitada?: boolean }
    const catalogo = async (ruta: string): Promise<Catalogo[]> => Object.values((await admin.pedir('get', ruta)).body as Record<string, Catalogo[]>)[0] ?? [];

    it('elige las disciplinas del catálogo', async () => {
      const antes = await catalogo('/disciplinas');
      expect(antes.length).toBeGreaterThan(3);
      expect(antes.filter((d) => d.ofrecida).map((d) => d.nombre)).toEqual(['Fútbol']);
      const id = (nombre: string): number | undefined => antes.find((d) => d.nombre === nombre)?.id;
      const respuesta = await admin.pedir('put', '/escuela/disciplinas', { disciplinas: [id('Hockey'), id('Rugby'), id('Rugby')] });
      expect((respuesta.body as { disciplinas: Catalogo[] }).disciplinas.filter((d) => d.ofrecida).map((d) => d.nombre)).toEqual(['Hockey', 'Rugby']);
      expect(await auditoria()).toMatchObject([{ accion: 'elegir_disciplinas', detalle: { disciplinas: { antes: ['Fútbol'], despues: ['Hockey', 'Rugby'] } } }]);
      expect((await admin.pedir('put', '/escuela/disciplinas', { disciplinas: [9999] })).status).toBe(404);
    });

    it('una forma de pago deshabilitada no sirve para pagos nuevos y los anteriores la conservan (RN-11)', async () => {
      const anteriores = async (): Promise<unknown> => (await dueno.query('select id, forma_pago_id from operacion where escuela_id = 1 order by id')).rows;
      const antes = await anteriores();
      const pagar = (n: number): ReturnType<Navegador['pedir']> =>
        admin.pedir('post', '/pagos', {
          operacionId: `7f3b1a52-7c3e-4c1d-9a51-00000000000${n}`,
          formaPagoId: 2,
          fechaPago: '2027-03-05',
          importe: '100.00',
          sinConexion: false,
          partes: [{ alumnoId: '4', concepto: 'cuotas', importe: '100.00' }],
        });
      expect((await catalogo('/formas-pago')).filter((f) => f.habilitada).map((f) => f.nombre)).toEqual(['Efectivo', 'Transferencia']);

      expect((await admin.pedir('put', '/formas-pago/2', { habilitada: false })).status).toBe(200);
      expect((await pagar(1)).body).toMatchObject({ status: 422, codigo: 'RN-11' });
      expect(await anteriores()).toEqual(antes);

      expect((await admin.pedir('put', '/formas-pago/2', { habilitada: true })).status).toBe(200);
      expect((await pagar(2)).status).toBe(201);
      expect(await auditoria()).toMatchObject([
        { accion: 'deshabilitar_forma_de_pago', detalle: { formaDePago: 'Transferencia' } },
        { accion: 'habilitar_forma_de_pago' },
        { accion: 'registrar_pago' },
      ]);
    });

    it('habilita una del catálogo que la escuela no tenía, y rechaza una que no existe', async () => {
      const mercadoPago = (await catalogo('/formas-pago')).find((f) => f.nombre === 'Mercado Pago');
      expect(mercadoPago?.habilitada).toBe(false);
      await admin.pedir('put', `/formas-pago/${mercadoPago?.id}`, { habilitada: true });
      expect((await catalogo('/formas-pago')).find((f) => f.nombre === 'Mercado Pago')?.habilitada).toBe(true);
      expect((await admin.pedir('put', '/formas-pago/9999', { habilitada: true })).status).toBe(404);
    });
  });

  it('nada de lo anterior tocó a la otra escuela', async () => {
    expect(await otraEscuela()).toMatchObject({
      dia_vencimiento: 5,
      color_primario: null,
      logo_ruta: null,
      recargos: [{ porcentaje: 5 }],
      disciplinas: [{ disciplina_id: 2 }],
      formas: [{ forma_pago_id: 1, habilitada: true }],
    });
  });
});
