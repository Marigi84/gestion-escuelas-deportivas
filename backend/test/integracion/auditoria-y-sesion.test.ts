import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { AuditoriaService } from '../../src/auditoria/auditoria.service.js';
import { BaseDeDatos } from '../../src/comun/base-de-datos.js';
import { CONFIGURACION } from '../../src/comun/configuracion.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { type BaseDePrueba, levantarBase } from './base-de-prueba.js';

const ADMIN = { escuelaId: 1n, usuarioId: 2n };

describe('auditoría (#48) y escuela de la sesión (#41)', () => {
  let base: BaseDePrueba;
  let app: INestApplication<App>;
  let baseDeDatos: BaseDeDatos;
  let auditoria: AuditoriaService;
  let dueno: Client;

  beforeAll(async () => {
    base = await levantarBase();
    dueno = new Client({ connectionString: base.urlDueno });
    await dueno.connect();
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIGURACION)
      .useValue({ entorno: 'prueba', urlBaseDeDatos: base.urlApp, sesionDeDemostracion: true })
      .compile();
    app = modulo.createNestApplication({ logger: false });
    configurarAplicacion(app);
    await app.init();
    baseDeDatos = app.get(BaseDeDatos);
    auditoria = app.get(AuditoriaService);
  });

  afterAll(async () => {
    await app?.close();
    await dueno?.end();
    await base?.contenedor.stop();
  });

  const registros = async (entidadId: string): Promise<unknown[]> =>
    (await dueno.query<Record<string, unknown>>('select usuario_id, escuela_id, entidad, accion, detalle, fecha from auditoria where entidad_id = $1', [entidadId])).rows;

  const cambiarTelefono = (telefono: string, entidadId: string, despues?: () => void): Promise<void> =>
    baseDeDatos.enEscuela(ADMIN, async (tx) => {
      await tx.configuracion.update({ where: { escuela_id: 1n }, data: { telefono } });
      await auditoria.registrar(tx, ADMIN, { entidad: 'configuracion', entidadId, accion: 'modificar', detalle: { telefono } });
      despues?.();
    });
  const telefono = async (): Promise<unknown> =>
    (await dueno.query<{ telefono: string }>('select telefono from configuracion where escuela_id = 1')).rows[0]?.telefono;

  it('al confirmar queda quién, cuándo, en qué escuela y qué hizo', async () => {
    const antes = Date.now();
    await cambiarTelefono('011 5555-0001', 'confirmada');
    const filas = await registros('confirmada');
    expect(filas).toEqual([
      {
        usuario_id: '2',
        escuela_id: '1',
        entidad: 'configuracion',
        accion: 'modificar',
        detalle: { telefono: '011 5555-0001' },
        fecha: expect.any(Date) as Date,
      },
    ]);
    const { fecha } = filas[0] as { fecha: Date };
    expect(Math.abs(fecha.getTime() - antes)).toBeLessThan(60_000);
  });

  it('si la operación falla no queda ni el cambio ni el registro', async () => {
    const previo = await telefono();
    await expect(
      cambiarTelefono('011 5555-9999', 'fallida', () => {
        throw new Error('falla a propósito');
      }),
    ).rejects.toThrow('falla a propósito');
    expect(await registros('fallida')).toEqual([]);
    expect(await telefono()).toBe(previo);
  });

  it('una operación de la plataforma se registra sin escuela', async () => {
    await baseDeDatos.$transaction((tx) =>
      auditoria.registrar(tx, { usuarioId: 1n, escuelaId: null }, { entidad: 'escuela', entidadId: 'plataforma', accion: 'crear' }),
    );
    expect(await registros('plataforma')).toMatchObject([{ usuario_id: '1', escuela_id: null, detalle: null }]);
  });

  it('la base rechaza registrar en otra escuela, modificar y borrar', async () => {
    await expect(
      baseDeDatos.enEscuela(ADMIN, (tx) =>
        auditoria.registrar(tx, { usuarioId: 2n, escuelaId: 999n }, { entidad: 'x', entidadId: 'ajena', accion: 'x' }),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(baseDeDatos.enEscuela(ADMIN, (tx) => tx.auditoria.updateMany({ data: { accion: 'otra' } }))).rejects.toThrow(/denied/i);
    await expect(baseDeDatos.enEscuela(ADMIN, (tx) => tx.auditoria.deleteMany())).rejects.toThrow(/denied/i);
  });

  it.each([{ contrasenaNueva: 'x' }, { cambios: [{ token: 'x' }] }, { alumno: { alergias: 'x' } }, { condicionesMedicas: 'x' }])(
    'no acepta credenciales ni datos de salud en el detalle: %j',
    async (detalle) => {
      await expect(
        baseDeDatos.enEscuela(ADMIN, (tx) => auditoria.registrar(tx, ADMIN, { entidad: 'x', entidadId: 'prohibida', accion: 'x', detalle })),
      ).rejects.toThrow('El detalle de la auditoría no puede llevar');
      expect(await registros('prohibida')).toEqual([]);
    },
  );

  it('la sesión devuelve el nombre y el color de la escuela, y sin color devuelve nulo', async () => {
    const pedir = (): request.Test => request(app.getHttpServer()).get('/api/v1/sesion');
    const conColor = await pedir();
    expect(conColor.status).toBe(200);
    expect(conColor.body).toMatchObject({
      rol: 'admin',
      escuela: { codigo: 'escuela-demo', nombre: 'Escuela Deportiva Demo', color: '#1B5E20', escudo: null },
    });

    await dueno.query('update configuracion set color_primario = null where escuela_id = 1');
    expect((await pedir()).body).toMatchObject({ escuela: { color: null } });
  });
});
