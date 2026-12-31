import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import { Client } from 'pg';
import type { Response } from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { CONFIGURACION } from '../../src/comun/configuracion.js';
import { RelojDeNegocio } from '../../src/comun/reloj-de-negocio.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { DEMORA_MINIMA } from '../../src/contrasena/contrasenas.service.js';
import { CorreoService, type Mensaje } from '../../src/correo/correo.service.js';
import { type BaseDePrueba, levantarBase } from './base-de-prueba.js';
import { ADMIN_DE_PRUEBA, Navegador } from './sesion-de-prueba.js';

// Criterios de #50 (RN-38, RN-46, RN-47), con el administrador de los datos ficticios (usuario 2).
const { mail } = ADMIN_DE_PRUEBA;
const NUEVA = 'otra-contrasena-1';
const RUTA = '/publico/restablecimientos-contrasena';
const DEMORA = 150;

describe('contraseña olvidada y cambio de contraseña (#50)', () => {
  let base: BaseDePrueba;
  let app: INestApplication<App>;
  let dueno: Client;
  let adelanto = 0;
  let enviados: Mensaje[] = [];
  let correoCaido = false;
  let hashOriginal: string;

  beforeAll(async () => {
    base = await levantarBase();
    dueno = new Client({ connectionString: base.urlDueno });
    await dueno.connect();
    hashOriginal = (await dueno.query<{ h: string }>('select contrasena_hash as h from usuario where id = 2')).rows[0]?.h ?? '';
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIGURACION)
      .useValue({ entorno: 'produccion', urlBaseDeDatos: base.urlApp, urlDeLaApp: 'https://app.ejemplo.test' })
      .overrideProvider(RelojDeNegocio)
      .useValue(new RelojDeNegocio(() => new Date(Date.now() + adelanto)))
      .overrideProvider(DEMORA_MINIMA)
      .useValue(DEMORA)
      .overrideProvider(CorreoService)
      .useValue({
        enviar: (mensaje: Mensaje) => {
          if (correoCaido) return Promise.reject(new Error('Resend respondió 500.'));
          enviados.push(mensaje);
          return Promise.resolve();
        },
      })
      .compile();
    app = modulo.createNestApplication({ logger: false });
    configurarAplicacion(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await dueno?.end();
    await base?.contenedor.stop();
  });

  beforeEach(async () => {
    adelanto = 0;
    enviados = [];
    correoCaido = false;
    await dueno.query('delete from sesion');
    await dueno.query('delete from restablecimiento_contrasena');
    await dueno.query(
      `update usuario set intentos_fallidos = 0, bloqueado_hasta = null, estado = 'activo', debe_cambiar_contrasena = false, contrasena_hash = $1 where id = 2`,
      [hashOriginal],
    );
  });

  const nuevo = (): Navegador => new Navegador(app);
  const avanzar = (minutos: number): void => {
    adelanto += minutos * 60_000;
  };
  const pedirEnlace = (para = mail): Promise<Response> => nuevo().pedir('post', RUTA, { mail: para });
  const usarEnlace = (token: string, contrasena = NUEVA): Promise<Response> => nuevo().pedir('put', `${RUTA}/${token}`, { contrasena });
  const tokenDe = (mensaje: Mensaje | undefined): string => mensaje?.boton?.direccion.split('/').at(-1) ?? '';
  const ingresarCon = async (contrasena: string): Promise<number> => (await nuevo().ingresar({ mail, contrasena })).status;
  const conSesion = async (): Promise<Navegador> => {
    const navegador = nuevo();
    expect((await navegador.ingresar()).status).toBe(201);
    return navegador;
  };
  async function enlace(): Promise<string> {
    await pedirEnlace();
    return tokenDe(enviados.at(-1));
  }

  describe('pedir el enlace', () => {
    it('llega a la casilla de la cuenta, y en la base queda solo el hash', async () => {
      const respuesta = await pedirEnlace(' ADMIN@escuela-demo.test ');
      expect(respuesta.status).toBe(204);
      expect(enviados).toHaveLength(1);
      expect(enviados[0]?.para).toBe(mail);
      expect(enviados[0]?.boton?.direccion).toMatch(/^https:\/\/app\.ejemplo\.test\/nueva-contrasena\/[\w-]{43}$/);
      const { rows } = await dueno.query<{ tipo: string; token_hash: string; minutos: number }>(
        `select tipo, token_hash, extract(epoch from vence_en - creado_en)::int / 60 as minutos from restablecimiento_contrasena`,
      );
      expect(rows).toEqual([{ tipo: 'restablecimiento', token_hash: rows[0]?.token_hash, minutos: 60 }]);
      expect(rows[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(rows[0]?.token_hash).not.toContain(tokenDe(enviados[0]));
    });

    it('la respuesta y la demora son iguales si el mail no existe, está de baja o falla el correo', async () => {
      const medir = async (para?: string): Promise<object> => {
        const inicio = performance.now();
        const { status, text } = await pedirEnlace(para);
        return { status, text, esperó: performance.now() - inicio >= DEMORA - 5 };
      };
      const normal = await medir();
      expect(normal).toMatchObject({ status: 204, esperó: true });
      expect(await medir('nadie@escuela-demo.test')).toEqual(normal);
      await dueno.query(`update usuario set estado = 'baja' where id = 2`);
      expect(await medir()).toEqual(normal);
      await dueno.query(`update usuario set estado = 'activo' where id = 2`);
      correoCaido = true;
      expect(await medir()).toEqual(normal);
      expect(enviados).toHaveLength(1);
    });

    it('envía 3 por hora como máximo, también si llegan a la vez', async () => {
      await Promise.all(Array.from({ length: 6 }, () => pedirEnlace()));
      expect(enviados).toHaveLength(3);
      avanzar(61);
      await pedirEnlace();
      expect(enviados).toHaveLength(4);
    });

    it('un envío que falló no cuenta en el límite', async () => {
      correoCaido = true;
      for (let i = 0; i < 3; i++) await pedirEnlace();
      correoCaido = false;
      await pedirEnlace();
      expect(enviados).toHaveLength(1);
    });
  });

  describe('usar el enlace', () => {
    it('sirve a los 59 minutos y una sola vez; cierra las sesiones y quita el bloqueo', async () => {
      const abierta = await conSesion();
      const token = await enlace();
      await dueno.query(`update usuario set bloqueado_hasta = now() + interval '1 day', intentos_fallidos = 5 where id = 2`);
      avanzar(59);
      expect((await usarEnlace(token)).status).toBe(204);
      expect((await dueno.query('select 1 from sesion where usuario_id = 2')).rowCount).toBe(0);
      expect((await abierta.pedir('get', '/sesion')).status).toBe(401);
      expect(await ingresarCon(ADMIN_DE_PRUEBA.contrasena)).toBe(401);
      expect(await ingresarCon(NUEVA)).toBe(201);
      const segunda = await usarEnlace(token, 'una-tercera-1');
      expect(segunda.status).toBe(404);
      expect(segunda.body).toMatchObject({ detail: 'El enlace venció o ya se usó. Pedí uno nuevo.' });
    });

    it('no sirve a los 61 minutos', async () => {
      const token = await enlace();
      avanzar(61);
      expect((await usarEnlace(token)).status).toBe(404);
      expect(await ingresarCon(ADMIN_DE_PRUEBA.contrasena)).toBe(201);
    });

    it('usado dos veces a la vez, solo una funciona', async () => {
      const token = await enlace();
      const respuestas = await Promise.all([usarEnlace(token), usarEnlace(token, 'una-tercera-1')]);
      expect(respuestas.map((r) => r.status).sort()).toEqual([204, 404]);
    });

    it('al usar uno, los demás dejan de servir', async () => {
      const [primero, segundo] = [await enlace(), await enlace()];
      expect((await usarEnlace(segundo)).status).toBe(204);
      expect((await usarEnlace(primero)).status).toBe(404);
    });

    it.each(['corta', 'ñ'.repeat(37)])('rechaza una contraseña de largo inválido sin gastar el enlace: %s', async (contrasena) => {
      const token = await enlace();
      expect((await usarEnlace(token, contrasena)).status).toBe(400);
      expect((await usarEnlace(token)).status).toBe(204);
    });

    it('rechaza una muy conocida, explica por qué y no gasta el enlace (#151)', async () => {
      const token = await enlace();
      const respuesta = await usarEnlace(token, 'Password123');
      expect(respuesta.status).toBe(422);
      expect(respuesta.body).toMatchObject({ codigo: 'RN-47', detail: expect.stringContaining('muy conocida') as string });
      expect((await usarEnlace(token, 'k7mvw2qz')).status).toBe(204);
    });

    it('no sirve si la cuenta se dio de baja', async () => {
      const token = await enlace();
      await dueno.query(`update usuario set estado = 'baja' where id = 2`);
      expect((await usarEnlace(token)).status).toBe(404);
    });
  });

  describe('cambiar la contraseña', () => {
    const cambiar = (navegador: Navegador, actual = ADMIN_DE_PRUEBA.contrasena, nueva = NUEVA): Promise<Response> =>
      navegador.pedir('put', '/sesion/contrasena', { actual, nueva });

    it('quien ya tenía una muy conocida sigue ingresando, pero no puede elegir otra igual de conocida (#151)', async () => {
      await dueno.query('update usuario set contrasena_hash = $1 where id = 2', [await hash('12345678', 4)]);
      const navegador = nuevo();
      expect((await navegador.ingresar({ mail, contrasena: '12345678' })).status).toBe(201);
      expect((await cambiar(navegador, '12345678', 'boca2027')).body).toMatchObject({ status: 422, codigo: 'RN-47' });
      expect((await cambiar(navegador, '12345678')).status).toBe(204);
    });

    it('sigue la sesión actual y se cierran las demás', async () => {
      const [actual, otra] = [await conSesion(), await conSesion()];
      expect((await cambiar(actual)).status).toBe(204);
      expect((await actual.pedir('get', '/sesion')).status).toBe(200);
      expect((await otra.pedir('get', '/sesion')).status).toBe(401);
      expect(await ingresarCon(NUEVA)).toBe(201);
    });

    it('un enlace pedido antes deja de servir', async () => {
      const token = await enlace();
      expect((await cambiar(await conSesion())).status).toBe(204);
      expect((await usarEnlace(token, 'una-tercera-1')).status).toBe(404);
    });

    it('pide la contraseña actual, y los intentos fallidos se cuentan como los del ingreso', async () => {
      const navegador = await conSesion();
      for (let i = 0; i < 5; i++) expect((await cambiar(navegador, 'incorrecta')).status).toBe(422);
      expect((await cambiar(navegador)).body).toMatchObject({ status: 422, codigo: 'RN-46' });
      expect(await ingresarCon(ADMIN_DE_PRUEBA.contrasena)).toBe(401);
      avanzar(16);
      expect((await cambiar(navegador)).status).toBe(204);
    });

    it('la nueva tiene que ser distinta', async () => {
      const respuesta = await cambiar(await conSesion(), ADMIN_DE_PRUEBA.contrasena, ADMIN_DE_PRUEBA.contrasena);
      expect(respuesta.body).toMatchObject({ status: 422, codigo: 'RN-47' });
    });

    it('sin sesión responde 401', async () => {
      expect((await cambiar(nuevo())).status).toBe(401);
    });

    it('con cambio obligatorio no puede usar nada más hasta cambiarla', async () => {
      await dueno.query('update usuario set debe_cambiar_contrasena = true where id = 2');
      const navegador = await conSesion();
      expect((await navegador.pedir('get', '/sesion')).body).toMatchObject({ debeCambiarContrasena: true });
      const rechazado = await navegador.pedir('get', '/copia-escuela');
      expect(rechazado.body).toMatchObject({ status: 403, codigo: 'RN-47' });
      expect((await cambiar(navegador)).status).toBe(204);
      expect((await navegador.pedir('get', '/copia-escuela')).status).toBe(200);
      expect((await navegador.pedir('get', '/sesion')).body).toMatchObject({ debeCambiarContrasena: false });
    });
  });

  it('cada paso queda en la auditoría, sin el enlace ni la contraseña', async () => {
    const desde = (await dueno.query<{ n: string }>('select coalesce(max(id), 0) as n from auditoria')).rows[0]?.n;
    await usarEnlace(await enlace());
    const { rows } = await dueno.query<{ accion: string; detalle: unknown }>('select accion, detalle from auditoria where id > $1 order by id', [desde]);
    expect(rows.map((fila) => fila.accion)).toEqual(['pedir_enlace_de_contrasena', 'fijar_contrasena_con_enlace']);
    expect(rows.every((fila) => fila.detalle === null)).toBe(true);
  });
});
