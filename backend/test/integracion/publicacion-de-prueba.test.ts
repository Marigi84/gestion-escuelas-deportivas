import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { encabezadosCsrf } from './csrf-de-prueba.js';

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
    const respuesta = await request(app.getHttpServer())
      .delete('/api/v1/sesion')
      .set('Origin', APP_WEB)
      .set(await encabezadosCsrf(app));
    expect(respuesta.status).toBe(204);
  });

  it('permite el pedido previo (CORS) de un pago desde la aplicación web', async () => {
    const respuesta = await request(app.getHttpServer())
      .options('/api/v1/pagos')
      .set('Origin', APP_WEB)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-csrf-token');
    expect(respuesta.status).toBe(204);
    expect(respuesta.headers['access-control-allow-origin']).toBe(APP_WEB);
    expect(respuesta.headers['access-control-allow-methods']).toContain('POST');
    expect(respuesta.headers['access-control-allow-headers']).toContain('x-csrf-token');
  });

  it('no habilita CORS para otra dirección', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/sesion').set('Origin', 'https://otro-sitio.example');
    expect(respuesta.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('no publica la página de documentación (solo en desarrollo)', async () => {
    expect((await request(app.getHttpServer()).get('/api/v1/docs')).status).toBe(404);
  });

  describe('token CSRF (ADR-011)', () => {
    it('va en una cookie segura que no se lee desde JavaScript ni se comparte con otros subdominios', async () => {
      const respuesta = await request(app.getHttpServer()).get('/api/v1/csrf').set('Origin', APP_WEB);
      expect(respuesta.status).toBe(200);
      expect(respuesta.headers['cache-control']).toBe('no-store');
      const { token } = respuesta.body as { token: string };
      expect(respuesta.get('Set-Cookie')).toEqual([`__Host-csrf=${token}; Path=/; HttpOnly; Secure; SameSite=Lax`]);
    });

    it('si el navegador ya tenía uno, devuelve el mismo', async () => {
      const { Cookie, 'X-CSRF-Token': token } = await encabezadosCsrf(app);
      const respuesta = await request(app.getHttpServer()).get('/api/v1/csrf').set('Cookie', Cookie);
      expect(respuesta.body).toEqual({ token });
    });

    it('otra dirección no puede leer el token', async () => {
      const respuesta = await request(app.getHttpServer()).get('/api/v1/csrf').set('Origin', 'https://otro-sitio.example');
      expect(respuesta.headers['access-control-allow-origin']).toBeUndefined();
    });

    it.each(['sin nada', 'solo con la cookie', 'solo con el encabezado', 'con otro token', 'con los dos vacíos'])(
      'un pedido que modifica, %s, responde 403 con el código CSRF',
      async (caso) => {
        const { Cookie, 'X-CSRF-Token': token } = await encabezadosCsrf(app);
        const encabezados: Record<string, string> = {
          'sin nada': {},
          'solo con la cookie': { Cookie },
          'solo con el encabezado': { 'X-CSRF-Token': token },
          'con otro token': { Cookie, 'X-CSRF-Token': 'A'.repeat(43) },
          'con los dos vacíos': { Cookie: '__Host-csrf=', 'X-CSRF-Token': '' },
        }[caso] ?? {};
        const respuesta = await request(app.getHttpServer()).delete('/api/v1/sesion').set(encabezados);
        expect(respuesta.status).toBe(403);
        expect(respuesta.headers['content-type']).toMatch(/^application\/problem\+json/);
        expect(respuesta.body).toMatchObject({ title: 'Acceso denegado', codigo: 'CSRF' });
      },
    );
  });
});
