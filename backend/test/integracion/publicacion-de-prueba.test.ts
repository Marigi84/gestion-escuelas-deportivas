import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';

// La API publicada en el entorno de prueba (#99): la aplicación web llama desde otro subdominio y, hasta el
// inicio de sesión (#49), recibe la sesión de demostración. Estas rutas no tocan la base, así que no hace
// falta levantarla: Prisma se conecta recién con la primera consulta.
const APP_WEB = 'https://app.sportgestor.com.ar';

describe('API publicada en el entorno de prueba', () => {
  let app: INestApplication<App>;
  const anterior = { ...process.env };

  beforeAll(async () => {
    process.env.ENTORNO = 'prueba';
    process.env.DATABASE_URL = 'postgresql://gestion_app:x@localhost:1/gestion';
    process.env.ORIGENES_PERMITIDOS = APP_WEB;
    process.env.SESION_DE_DEMOSTRACION = 'si';
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication({ logger: false });
    configurarAplicacion(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    process.env = anterior;
  });

  it('responde la sesión de administrador de la escuela de demostración', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/sesion').set('Origin', APP_WEB);
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toMatchObject({ rol: 'admin', escuela: { codigo: 'escuela-demo' } });
    expect(respuesta.headers['access-control-allow-origin']).toBe(APP_WEB);
    expect(respuesta.headers['access-control-allow-credentials']).toBe('true');
  });

  it('cerrar la sesión de demostración responde 204', async () => {
    const respuesta = await request(app.getHttpServer()).delete('/api/v1/sesion').set('Origin', APP_WEB);
    expect(respuesta.status).toBe(204);
  });

  it('permite el pedido previo (CORS) de un pago desde la aplicación web', async () => {
    const respuesta = await request(app.getHttpServer())
      .options('/api/v1/pagos')
      .set('Origin', APP_WEB)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');
    expect(respuesta.status).toBe(204);
    expect(respuesta.headers['access-control-allow-origin']).toBe(APP_WEB);
    expect(respuesta.headers['access-control-allow-methods']).toContain('POST');
  });

  it('no habilita CORS para otra dirección', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/sesion').set('Origin', 'https://otro-sitio.example');
    expect(respuesta.headers['access-control-allow-origin']).toBeUndefined();
  });
});
