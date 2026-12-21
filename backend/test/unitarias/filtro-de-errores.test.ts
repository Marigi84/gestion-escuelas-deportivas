import { BadRequestException, Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { ConflictoError, NoAutenticadoError, NoEncontradoError, ReglaDeNegocioError } from '../../src/comun/errores.js';

@Controller('prueba')
class ControladorDePrueba {
  @Get('regla')
  regla(): never {
    throw new ReglaDeNegocioError('RN-15', 'El pago supera la deuda del alumno.');
  }

  @Get('sin-sesion')
  sinSesion(): never {
    throw new NoAutenticadoError();
  }

  @Get('conflicto')
  conflicto(): never {
    throw new ConflictoError('El identificador ya fue usado.');
  }

  @Get('no-encontrado')
  noEncontrado(): never {
    throw new NoEncontradoError();
  }

  @Get('invalido')
  invalido(): never {
    throw new BadRequestException('Falta el DNI.');
  }

  @Get('inesperado')
  inesperado(): never {
    throw new Error('detalle interno que no se muestra');
  }
}

describe('FiltroDeErrores', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ controllers: [ControladorDePrueba] }).compile();
    app = modulo.createNestApplication({ logger: false });
    configurarAplicacion(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('una regla de negocio responde 422 con su código', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/prueba/regla');
    expect(respuesta.status).toBe(422);
    expect(respuesta.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(respuesta.body).toEqual({
      type: 'about:blank',
      title: 'Regla de negocio no cumplida',
      status: 422,
      detail: 'El pago supera la deuda del alumno.',
      instance: '/api/v1/prueba/regla',
      codigo: 'RN-15',
    });
  });

  it('sin sesión responde 401', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/prueba/sin-sesion');
    expect(respuesta.status).toBe(401);
    expect(respuesta.body).toMatchObject({ title: 'Sesión no iniciada', detail: 'No hay una sesión iniciada.' });
  });

  it('un conflicto responde 409', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/prueba/conflicto');
    expect(respuesta.status).toBe(409);
    expect(respuesta.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(respuesta.body).toMatchObject({ title: 'Conflicto', detail: 'El identificador ya fue usado.' });
  });

  it('algo que no existe o es de otra escuela responde 404', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/prueba/no-encontrado');
    expect(respuesta.status).toBe(404);
    expect(respuesta.body).toMatchObject({ title: 'No encontrado' });
  });

  it('un pedido inválido responde 400 con el título en español', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/prueba/invalido');
    expect(respuesta.status).toBe(400);
    expect(respuesta.body).toMatchObject({ title: 'Pedido inválido', detail: 'Falta el DNI.' });
  });

  it('una ruta que no existe responde 404', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/no-existe');
    expect(respuesta.status).toBe(404);
    expect(respuesta.body).toMatchObject({ title: 'No encontrado', instance: '/api/v1/no-existe' });
  });

  it('un error inesperado responde 500 sin mostrar el detalle interno', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/prueba/inesperado');
    expect(respuesta.status).toBe(500);
    expect(respuesta.body).toMatchObject({ title: 'Error interno', detail: 'Ocurrió un error inesperado.' });
    expect(JSON.stringify(respuesta.body)).not.toContain('detalle interno');
  });

  it('no anuncia la tecnología del servidor', async () => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/no-existe');
    expect(respuesta.headers['x-powered-by']).toBeUndefined();
  });
});
