import { Controller, Get, type INestApplication, Query } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { esquemaDePaginacion, type Paginacion } from '../../src/comun/paginacion.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';

@Controller('listado')
class ListadoDePrueba {
  @Get()
  listar(@Query({ schema: esquemaDePaginacion }) paginacion: Paginacion): Paginacion {
    return paginacion;
  }
}

describe('Paginación de los listados (ADR-014, RNF-02)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ controllers: [ListadoDePrueba] }).compile();
    app = modulo.createNestApplication({ logger: false });
    configurarAplicacion(app);
    await app.init();
  });

  afterAll(() => app?.close());

  const pedir = (consulta: string): request.Test => request(app.getHttpServer()).get(`/api/v1/listado${consulta}`);

  it('sin parámetros usa la página 0 de 50 filas', async () => {
    expect((await pedir('')).body).toEqual({ pagina: 0, tamano: 50 });
  });

  it('convierte los parámetros a números y acepta hasta 100 filas', async () => {
    expect((await pedir('?pagina=3&tamano=100')).body).toEqual({ pagina: 3, tamano: 100 });
  });

  it.each([
    ['?tamano=101', 'tamano: El tamaño máximo es 100.'],
    ['?tamano=0', 'tamano: El tamaño mínimo es 1.'],
    ['?pagina=-1', 'pagina: La primera página es la 0.'],
    ['?pagina=dos', 'pagina: Tiene que ser un número.'],
  ])('%s responde 400 y dice qué está mal', async (consulta, detail) => {
    const respuesta = await pedir(consulta);
    expect(respuesta.status).toBe(400);
    expect(respuesta.body).toMatchObject({ detail });
  });
});
