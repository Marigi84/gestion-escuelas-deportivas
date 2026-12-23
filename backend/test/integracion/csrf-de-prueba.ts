import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';

/** Pide el token como la aplicación web y devuelve los encabezados que lleva un pedido que modifica datos. */
export async function encabezadosCsrf(app: INestApplication<App>): Promise<{ Cookie: string; 'X-CSRF-Token': string }> {
  const respuesta = await request(app.getHttpServer()).get('/api/v1/csrf');
  const [cookie = ''] = respuesta.get('Set-Cookie') ?? [];
  return { Cookie: cookie.split(';')[0] ?? '', 'X-CSRF-Token': (respuesta.body as { token: string }).token };
}
