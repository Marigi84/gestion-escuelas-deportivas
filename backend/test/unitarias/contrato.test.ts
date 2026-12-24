import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { CONFIGURACION } from '../../src/comun/configuracion.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { crearContrato } from '../../src/contrato/contrato.js';

describe('Contrato OpenAPI', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIGURACION)
      .useValue({ entorno: 'prueba', urlBaseDeDatos: 'postgresql://sin-base', urlDeLaApp: 'https://app.ejemplo.test' })
      .compile();
    app = modulo.createNestApplication({ logger: false });
    configurarAplicacion(app);
    await app.init();
  });

  afterAll(() => app?.close());

  it('openapi.json está al día con el código (si falla: npm run contrato)', () => {
    const archivo = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'openapi.json'), 'utf8')) as unknown;
    expect(JSON.parse(JSON.stringify(crearContrato(app)))).toEqual(archivo);
  });

  it('cada respuesta con datos tiene su esquema y cada pedido que modifica documenta el 403', () => {
    for (const [ruta, metodos] of Object.entries(crearContrato(app).paths)) {
      for (const [metodo, operacion] of Object.entries(metodos as Record<string, { responses: Record<string, { content?: unknown }> }>)) {
        const nombre = `${metodo} ${ruta}`;
        for (const [estado, respuesta] of Object.entries(operacion.responses)) {
          if (estado !== '204') expect(respuesta.content, `${nombre} ${estado}`).toBeDefined();
        }
        if (metodo !== 'get') expect(operacion.responses, nombre).toHaveProperty('403');
      }
    }
  });
});
