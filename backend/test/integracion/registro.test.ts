import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CONFIGURACION, type Configuracion } from '../../src/comun/configuracion.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { ADMIN_DE_PRUEBA, Navegador } from './sesion-de-prueba.js';

// Criterios de #56 (CU-22, RN-41).
const RUTA = '/publico/escuelas';
const CLAVE = 'clave-de-bruno-1';
const DEMORA = 400;

describe('registro público de escuelas (#56)', () => {
  let prueba: AplicacionDePrueba;
  let numero = 0;
  let mail = '';

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar({ registroAbierto: true }, DEMORA);
  });
  afterAll(() => prueba?.detener());

  beforeEach(async () => {
    prueba.reiniciar();
    abrir(true);
    mail = `bruno${++numero}@club.test`;
    // Las de las otras pruebas no cuentan en el límite del día.
    await prueba.dueno.query(`update escuela set fecha_alta = date '2026-01-01'; delete from restablecimiento_contrasena;`);
  });

  const abrir = (abierto: boolean): void => {
    prueba.app.get<Configuracion>(CONFIGURACION).registroAbierto = abierto;
  };
  const registrar = (cambios: object = {}): Promise<Response> =>
    new Navegador(prueba.app).pedir('post', RUTA, { nombre: 'Club Ñandú', administrador: { nombre: 'Bruno', apellido: 'Ejemplo', mail }, ...cambios });
  const cantidad = async (): Promise<number> => Number((await prueba.dueno.query<{ n: string }>('select count(*) as n from escuela')).rows[0]?.n);

  it('no puede entrar hasta confirmar el mail con el enlace; después entra a su escuela', async () => {
    const respuesta = await registrar();
    expect(respuesta.status).toBe(204);
    expect(prueba.enviados).toMatchObject([{ para: mail, asunto: 'Confirmá tu mail para empezar con SportGestor' }]);
    expect((await new Navegador(prueba.app).ingresar({ mail, contrasena: CLAVE })).status).toBe(401);
    const { rows } = await prueba.dueno.query('select mail_verificado from usuario where mail = $1', [mail]);
    expect(rows).toEqual([{ mail_verificado: false }]);

    await new Navegador(prueba.app).pedir('put', `/publico/restablecimientos-contrasena/${prueba.tokenPara(mail)}`, { contrasena: CLAVE });
    const bruno = new Navegador(prueba.app);
    const sesion = await bruno.ingresar({ mail, contrasena: CLAVE });
    expect(sesion.body).toMatchObject({ usuario: 'Bruno Ejemplo', rol: 'admin', escuela: { nombre: 'Club Ñandú', codigo: 'club-nandu' } });
    expect((await bruno.pedir('get', '/escuela')).body).toMatchObject({ diaVencimiento: 10 });
    const { rows: autor } = await prueba.dueno.query(
      `select u.mail from auditoria a join usuario u on u.id = a.usuario_id where a.accion = 'registrarse' order by a.id desc limit 1`,
    );
    expect(autor).toEqual([{ mail }]);
  });

  it('con un mail que ya existe responde igual, no crea nada y avisa a la casilla', async () => {
    const medir = async (cambios?: object): Promise<{ respuesta: Response; ms: number }> => {
      const inicio = performance.now();
      const respuesta = await registrar(cambios);
      return { respuesta, ms: performance.now() - inicio };
    };
    const nuevo = await medir();
    const antes = await cantidad();
    const existente = await medir({ administrador: { nombre: 'X', apellido: 'X', mail: ADMIN_DE_PRUEBA.mail.toUpperCase() } });
    expect([existente.respuesta.status, existente.respuesta.text]).toEqual([nuevo.respuesta.status, nuevo.respuesta.text]);
    expect(Object.keys(existente.respuesta.headers).sort()).toEqual(Object.keys(nuevo.respuesta.headers).sort());
    expect(nuevo.ms).toBeGreaterThanOrEqual(DEMORA - 5);
    expect(existente.ms).toBeGreaterThanOrEqual(DEMORA - 5);
    expect(await cantidad()).toBe(antes);
    expect(prueba.enviados.at(-1)).toMatchObject({ para: ADMIN_DE_PRUEBA.mail, asunto: 'Ya tenés una cuenta en SportGestor' });
  });

  it('dos escuelas con el mismo nombre tienen códigos distintos, también si llegan a la vez', async () => {
    const otro = (n: number): object => ({ nombre: 'Club Gemelo', administrador: { nombre: 'B', apellido: 'E', mail: `gemelo${n}@club.test` } });
    const respuestas = await Promise.all([registrar(otro(1)), registrar(otro(2))]);
    expect(respuestas.map((r) => r.status)).toEqual([204, 204]);
    const { rows } = await prueba.dueno.query(`select codigo from escuela where nombre = 'Club Gemelo' order by codigo`);
    expect(rows).toEqual([{ codigo: 'club-gemelo' }, { codigo: 'club-gemelo-2' }]);
  });

  it('cerrado: lo informa y rechaza el pedido sin guardar nada', async () => {
    abrir(false);
    const antes = await cantidad();
    expect((await new Navegador(prueba.app).pedir('get', '/publico/registro')).body).toEqual({ abierto: false });
    expect((await registrar()).body).toMatchObject({ status: 403, codigo: 'REGISTRO_CERRADO' });
    expect([await cantidad(), prueba.enviados]).toEqual([antes, []]);
    abrir(true);
    expect((await new Navegador(prueba.app).pedir('get', '/publico/registro')).body).toEqual({ abierto: true });
  });

  it('después de 20 escuelas en el día, pide volver mañana, tenga o no cuenta el mail', async () => {
    await prueba.dueno.query(`insert into escuela (nombre, codigo, estado, fecha_alta)
      select 'Relleno', 'relleno-' || n, 'activa', (now() at time zone 'America/Argentina/Buenos_Aires')::date from generate_series(1, 20) n`);
    expect((await registrar()).status).toBe(503);
    expect((await registrar({ administrador: { nombre: 'X', apellido: 'X', mail: ADMIN_DE_PRUEBA.mail } })).status).toBe(503);
  });

  it.each([{ nombre: '' }, { administrador: { nombre: 'B', apellido: 'E', mail: 'no-es-mail' } }, { codigo: 'elegido' }])('rechaza datos inválidos: %j', async (cambio) => {
    expect((await registrar(cambio)).status).toBe(400);
  });
});
