import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { type BaseDePrueba, levantarBase } from './base-de-prueba.js';

describe('Arranque de la API', () => {
  let base: BaseDePrueba;
  let app: INestApplication<App>;

  beforeAll(async () => {
    base = await levantarBase();
    process.env.ENTORNO = 'prueba';
    process.env.DATABASE_URL = base.urlApp;
    process.env.URL_APP = 'https://app.ejemplo.test';
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication({ logger: false });
    configurarAplicacion(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await base?.contenedor.stop();
  });

  it('la salud responde UP con la base conectada', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/salud');
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ estado: 'UP' });
  });

  it('sin sesión, la sesión actual responde 401 en Problem Details', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/sesion');
    expect(respuesta.status).toBe(401);
    expect(respuesta.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(respuesta.body).toMatchObject({ title: 'Sesión no iniciada' });
  });
});
