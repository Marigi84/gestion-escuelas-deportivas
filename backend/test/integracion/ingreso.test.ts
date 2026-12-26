import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { CONFIGURACION } from '../../src/comun/configuracion.js';
import { RelojDeNegocio } from '../../src/comun/reloj-de-negocio.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { esquemaDeSesion, type SesionActual } from '../../src/sesion/sesion.esquemas.js';
import { type BaseDePrueba, levantarBase } from './base-de-prueba.js';
import { ADMIN_DE_PRUEBA, Navegador } from './sesion-de-prueba.js';

// Criterios de #49 (CU-29). De los datos ficticios (V100): el usuario 1 es superadministrador y el 2 administra
// la escuela 1. Acá se agrega la escuela 2 y la usuaria 6, que administra las dos.
const SUPERADMIN = { mail: 'soporte@plataforma-demo.test', contrasena: 'demo1234' };
const DOS_ESCUELAS = { mail: 'dos@escuela-demo.test', contrasena: 'demo1234' };
const MINUTO = 60_000;

describe('inicio de sesión (#49)', () => {
  let base: BaseDePrueba;
  let app: INestApplication<App>;
  let dueno: Client;
  /** Cuánto se adelanta el reloj del servidor. */
  let adelanto = 0;
  const avanzar = (minutos: number): void => {
    adelanto += minutos * MINUTO;
  };

  beforeAll(async () => {
    base = await levantarBase();
    dueno = new Client({ connectionString: base.urlDueno });
    await dueno.connect();
    await dueno.query(`
      insert into escuela (nombre, codigo, estado, fecha_alta, fecha_baja) values
        ('Club Vecino', 'club-vecino', 'activa', '2027-01-05', null), ('Club Cerrado', 'club-cerrado', 'baja', '2027-01-05', '2027-02-05');
      insert into configuracion (escuela_id, color_primario, dia_vencimiento, descuento_hermanos) values (2, null, 10, 0);
      insert into escuela_forma_pago values (2, 1);
      insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena, nombre, apellido)
        select 'Dos@escuela-demo.test', true, 'activo', false, contrasena_hash, 0, false, 'Ana', 'Ficticia' from usuario where id = 2;
      insert into usuario_escuela values (6, 1, 'activo', '2027-01-05'), (6, 2, 'activo', '2027-01-05'), (6, 3, 'activo', '2027-01-05');`);
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIGURACION)
      .useValue({ entorno: 'produccion', urlBaseDeDatos: base.urlApp, urlDeLaApp: 'https://app.ejemplo.test' })
      .overrideProvider(RelojDeNegocio)
      .useValue(new RelojDeNegocio(() => new Date(Date.now() + adelanto)))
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
    await dueno.query(`
      delete from sesion;
      update usuario set intentos_fallidos = 0, bloqueado_hasta = null, estado = 'activo', mail_verificado = mail is not null;
      update usuario_escuela set estado = 'activo';
      update escuela set estado = 'activa', fecha_baja = null where id in (1, 2)`);
  });

  const nuevo = (): Navegador => new Navegador(app);
  const conSesion = async (...datos: Parameters<Navegador['ingresar']>): Promise<Navegador> => {
    const navegador = nuevo();
    expect((await navegador.ingresar(...datos)).status).toBe(201);
    return navegador;
  };
  const fallar = (veces: number): Promise<unknown> =>
    Array.from({ length: veces }).reduce<Promise<unknown>>(
      (previo) => previo.then(() => nuevo().ingresar({ ...ADMIN_DE_PRUEBA, contrasena: 'incorrecta' })),
      Promise.resolve(),
    );
  const intentos = async (): Promise<number> =>
    (await dueno.query<{ n: number }>('select intentos_fallidos as n from usuario where id = 2')).rows[0]?.n ?? -1;

  describe('entrar', () => {
    it('el administrador de una sola escuela entra directo, sin distinguir mayúsculas en el mail', async () => {
      const respuesta = await nuevo().ingresar({ ...ADMIN_DE_PRUEBA, mail: ' Admin@Escuela-Demo.test ' });
      expect(respuesta.status).toBe(201);
      expect(esquemaDeSesion.parse(respuesta.body)).toEqual(respuesta.body);
      expect(respuesta.body).toEqual({
        usuarioId: '2',
        usuario: 'admin@escuela-demo.test',
        rol: 'admin',
        escuela: { codigo: 'escuela-demo', nombre: 'Escuela Deportiva Demo', color: '#1B5E20', escudo: null },
        modoSoporte: false,
        puedeCambiarDeEscuela: false,
        debeCambiarContrasena: false,
      } satisfies SesionActual);
    });

    it('el superadministrador entra sin escuela y no accede a los datos de las escuelas', async () => {
      const navegador = await conSesion(SUPERADMIN);
      expect((await navegador.pedir('get', '/sesion')).body).toMatchObject({ rol: 'superadmin', escuela: null });
      expect((await navegador.pedir('get', '/copia-escuela')).status).toBe(403);
      expect((await navegador.pedir('post', '/sesion', { escuela: 'escuela-demo' })).status).toBe(403);
    });

    it('la cookie es HttpOnly, Secure y SameSite=Lax, y en la base queda solo el hash', async () => {
      const navegador = nuevo();
      const respuesta = await navegador.ingresar();
      const cookie = respuesta.get('Set-Cookie')?.find((c) => c.startsWith('__Host-sesion='));
      for (const parte of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) expect(cookie).toContain(parte);
      const { rows } = await dueno.query<{ token_hash: string }>('select token_hash from sesion');
      expect(rows).toHaveLength(1);
      expect(rows[0]?.token_hash).not.toBe(navegador.cookie('__Host-sesion'));
    });

    it('el token CSRF se renueva al entrar y al salir', async () => {
      const navegador = nuevo();
      await navegador.pedir('get', '/csrf');
      const antes = navegador.cookie('__Host-csrf');
      await navegador.ingresar();
      const adentro = navegador.cookie('__Host-csrf');
      await navegador.pedir('delete', '/sesion');
      expect(new Set([antes, adentro, navegador.cookie('__Host-csrf')]).size).toBe(3);
    });

    it('entrar de nuevo en el mismo navegador cierra la sesión anterior', async () => {
      const navegador = await conSesion();
      await navegador.ingresar();
      expect((await dueno.query('select 1 from sesion')).rowCount).toBe(1);
    });

    it.each([
      [`update usuario set estado = 'baja' where id = 2`, /dada de baja/],
      [`update usuario set mail_verificado = false where id = 2`, /verificaste tu mail/],
      [`update usuario_escuela set estado = 'baja' where usuario_id = 2`, /ninguna escuela activa/],
      [`update escuela set estado = 'baja', fecha_baja = '2027-02-05' where id = 1`, /ninguna escuela activa/],
    ])('con la contraseña correcta explica por qué no puede entrar: %s', async (cambio, motivo) => {
      await dueno.query(cambio);
      const respuesta = await nuevo().ingresar();
      expect(respuesta.status).toBe(403);
      expect((respuesta.body as { detail: string }).detail).toMatch(motivo);
      expect((await dueno.query('select 1 from sesion')).rowCount).toBe(0);
    });

    it('queda en la auditoría', async () => {
      const navegador = await conSesion();
      await navegador.pedir('delete', '/sesion');
      const { rows } = await dueno.query("select usuario_id, escuela_id, accion from auditoria where entidad = 'usuario' order by id desc limit 2");
      expect(rows).toEqual([
        { usuario_id: '2', escuela_id: '1', accion: 'cerrar_sesion' },
        { usuario_id: '2', escuela_id: '1', accion: 'ingresar' },
      ]);
    });
  });

  describe('intentos fallidos (RN-46)', () => {
    it('un mail que no existe, una contraseña incorrecta y un ingreso bloqueado responden lo mismo', async () => {
      const inexistente = await nuevo().ingresar({ mail: 'nadie@escuela-demo.test', contrasena: 'demo1234' });
      const incorrecta = await nuevo().ingresar({ ...ADMIN_DE_PRUEBA, contrasena: 'incorrecta' });
      await fallar(4);
      const bloqueado = await nuevo().ingresar();
      expect(inexistente.status).toBe(401);
      expect(incorrecta.body).toEqual(inexistente.body);
      expect(bloqueado.body).toEqual(inexistente.body);
    });

    it('después de 4 fallidos, un ingreso correcto pone el contador en cero', async () => {
      await fallar(4);
      expect(await intentos()).toBe(4);
      await conSesion();
      expect(await intentos()).toBe(0);
    });

    it('al quinto se bloquea 15 minutos aunque después la contraseña sea correcta', async () => {
      await fallar(5);
      expect((await nuevo().ingresar()).status).toBe(401);
      avanzar(14);
      expect((await nuevo().ingresar()).status).toBe(401);
      avanzar(2);
      expect((await nuevo().ingresar()).status).toBe(201);
    });

    it('cuando termina el bloqueo la cuenta empieza de nuevo', async () => {
      await fallar(5);
      avanzar(16);
      await fallar(1);
      expect(await intentos()).toBe(1);
      expect((await nuevo().ingresar()).status).toBe(201);
    });

    it('cinco intentos a la vez se cuentan los cinco', async () => {
      await Promise.all(Array.from({ length: 5 }, () => fallar(1)));
      expect((await nuevo().ingresar()).status).toBe(401);
    });
  });

  describe('vencimiento', () => {
    it('vence a los 30 minutos sin actividad', async () => {
      const navegador = await conSesion();
      avanzar(31);
      expect((await navegador.pedir('get', '/sesion')).status).toBe(401);
    });

    it('con actividad sigue, pero siempre vence a las 8 horas', async () => {
      const navegador = await conSesion();
      for (let minutos = 25; minutos < 480; minutos += 25) {
        avanzar(25);
        expect((await navegador.pedir('get', '/sesion')).status, `a los ${minutos} minutos`).toBe(200);
      }
      avanzar(6);
      expect((await navegador.pedir('get', '/sesion')).status).toBe(401);
    });

    it('si dan de baja al usuario o a la escuela, la sesión deja de servir en el momento', async () => {
      const navegador = await conSesion();
      await dueno.query("update escuela set estado = 'baja', fecha_baja = '2027-02-05' where id = 1");
      expect((await navegador.pedir('get', '/sesion')).status).toBe(401);
      await dueno.query("update escuela set estado = 'activa', fecha_baja = null where id = 1; update usuario set estado = 'baja' where id = 2");
      expect((await navegador.pedir('get', '/sesion')).status).toBe(401);
    });

    it('después de cerrarla, el identificador ya no sirve', async () => {
      const navegador = await conSesion();
      const robada = navegador.cookie('__Host-sesion') ?? '';
      expect((await navegador.pedir('delete', '/sesion')).status).toBe(204);
      expect(navegador.cookie('__Host-sesion')).toBeUndefined();
      navegador.ponerCookie('__Host-sesion', robada);
      expect((await navegador.pedir('get', '/sesion')).status).toBe(401);
    });
  });

  describe('varias escuelas', () => {
    const pagoDe = (alumnoId: number): object => ({
      operacionId: crypto.randomUUID(),
      formaPagoId: 1,
      fechaPago: '2027-03-10',
      importe: '1000.00',
      sinConexion: false,
      partes: [{ alumnoId, concepto: 'cuotas', importe: '1000.00' }],
    });

    it('entra sin escuela, ve solo las activas y hasta elegir no accede a ningún dato', async () => {
      const navegador = nuevo();
      expect((await navegador.ingresar(DOS_ESCUELAS)).body).toMatchObject({ usuario: 'Ana Ficticia', escuela: null, puedeCambiarDeEscuela: true });
      expect((await navegador.pedir('get', '/sesion/escuelas')).body).toEqual({
        escuelas: [{ codigo: 'club-vecino', nombre: 'Club Vecino' }, { codigo: 'escuela-demo', nombre: 'Escuela Deportiva Demo' }],
      });
      expect((await navegador.pedir('get', '/copia-escuela')).status).toBe(403);
      expect((await navegador.pedir('post', '/sesion', { escuela: 'club-vecino' })).body).toMatchObject({ escuela: { codigo: 'club-vecino', color: null } });
      expect((await navegador.pedir('get', '/copia-escuela')).body).toMatchObject({ escuela: { codigo: 'club-vecino' }, alumnos: [] });
    });

    it('al cambiar se crea una sesión nueva, la anterior deja de servir y no se alargan las 8 horas', async () => {
      const navegador = await conSesion(DOS_ESCUELAS, 'escuela-demo');
      const anterior = navegador.cookie('__Host-sesion') ?? '';
      const vence = async (): Promise<unknown> => (await dueno.query('select vence_en from sesion')).rows;
      const antes = await vence();
      avanzar(10);
      expect((await navegador.pedir('post', '/sesion', { escuela: 'club-vecino' })).status).toBe(201);
      expect(navegador.cookie('__Host-sesion')).not.toBe(anterior);
      expect(await vence()).toEqual(antes);
      const viejo = nuevo();
      viejo.ponerCookie('__Host-sesion', anterior);
      expect((await viejo.pedir('get', '/sesion')).status).toBe(401);
    });

    it.each(['club-vecino', 'club-cerrado', 'no-existe'])('no puede elegir una escuela que no administra o que no está activa: %s', async (escuela) => {
      const navegador = await conSesion();
      expect((await navegador.pedir('post', '/sesion', { escuela })).status).toBe(404);
      expect((await navegador.pedir('get', '/sesion')).body).toMatchObject({ escuela: { codigo: 'escuela-demo' } });
    });

    it('el administrador de una escuela que pide un dato de otra recibe 404', async () => {
      const navegador = await conSesion(DOS_ESCUELAS, 'club-vecino');
      expect((await navegador.pedir('post', '/pagos', pagoDe(1))).status).toBe(404);
      const propio = await conSesion();
      expect((await propio.pedir('post', '/pagos', pagoDe(1))).status).toBe(201);
    });

    it('elegir una escuela sin sesión responde 401', async () => {
      expect((await nuevo().pedir('post', '/sesion', { escuela: 'escuela-demo' })).status).toBe(401);
    });
  });

  it.each([{}, { mail: 'a@b.c' }, { mail: '', contrasena: 'x' }, { ...ADMIN_DE_PRUEBA, escuela: 'escuela-demo' }])('datos incompletos responden 400: %j', async (datos) => {
    expect((await nuevo().pedir('post', '/sesion', datos)).status).toBe(400);
  });
});
