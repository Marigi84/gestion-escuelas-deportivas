import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AccesosDeSoporte } from '../../src/plataforma/soporte.esquemas.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { ADMIN_DE_PRUEBA, Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #52 (CU-23, RN-43) y casos PR-SOP-01 y PR-SOP-02.
const ENTRAR = '/plataforma/escuelas/1/soporte';

describe('modo soporte (#52)', () => {
  let prueba: AplicacionDePrueba;
  let soporte: Navegador;

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar();
  });
  afterAll(() => prueba?.detener());

  beforeEach(async () => {
    prueba.reiniciar();
    await prueba.dueno.query(`delete from sesion; delete from acceso_soporte; delete from auditoria; update escuela set estado = 'activa', fecha_alta = '2026-01-01', fecha_baja = null`);
    soporte = new Navegador(prueba.app);
    await soporte.ingresar(SUPERADMIN_DE_PRUEBA);
  });

  const accesos = async (navegador = soporte): Promise<AccesosDeSoporte> => (await navegador.pedir('get', '/plataforma/accesos-soporte')).body as AccesosDeSoporte;
  /** Una conexión nueva de la plataforma, para mirar el registro mientras la otra sigue en la escuela. */
  async function otro(): Promise<Navegador> {
    const navegador = new Navegador(prueba.app);
    await navegador.ingresar(SUPERADMIN_DE_PRUEBA);
    return navegador;
  }

  it('entra a la escuela, consulta sus datos y sale; el acceso queda con usuario, escuela, entrada y salida', async () => {
    const entrada = await soporte.pedir('post', ENTRAR);
    expect(entrada.status).toBe(201);
    expect(entrada.body).toMatchObject({ rol: 'superadmin', modoSoporte: true, escuela: { codigo: 'escuela-demo' } });
    expect((await soporte.pedir('get', '/escuela')).body).toMatchObject({ codigo: 'escuela-demo' });
    expect((await soporte.pedir('get', '/administradores')).status).toBe(200);
    expect(await accesos(await otro())).toMatchObject({
      total: 1,
      datos: [{ usuario: SUPERADMIN_DE_PRUEBA.mail, escuela: 'Escuela Deportiva Demo', inicio: expect.any(String) as string, fin: null }],
    });

    const salida = await soporte.pedir('delete', '/plataforma/soporte');
    expect(salida.status).toBe(200);
    expect(salida.body).toMatchObject({ rol: 'superadmin', modoSoporte: false, escuela: null });
    expect((await soporte.pedir('get', '/escuela')).status).toBe(403);
    const [acceso] = (await accesos()).datos;
    expect(new Date(acceso?.fin ?? 0).getTime()).toBeGreaterThanOrEqual(new Date(acceso?.inicio ?? '').getTime());
    expect((await prueba.acciones('escuela', '1')).map((a) => a.accion)).toEqual(['entrar_en_modo_soporte', 'salir_del_modo_soporte']);
    expect((await soporte.pedir('delete', '/plataforma/soporte')).status).toBe(409);
  });

  it('todo lo que modifica se rechaza con 403 y no cambia nada', async () => {
    const foto = async (): Promise<unknown[]> =>
      (
        await prueba.dueno.query(`select (select json_agg(c) from configuracion c) as c, (select json_agg(e) from escuela e) as e,
          (select json_agg(o) from operacion o) as o, (select json_agg(u) from usuario u) as u, (select json_agg(ue) from usuario_escuela ue) as ue,
          (select json_agg(f) from escuela_forma_pago f) as f`)
      ).rows as unknown[];
    await soporte.pedir('post', ENTRAR);
    const antes = await foto();
    const intentos: [('post' | 'put' | 'delete'), string, object?][] = [
      ['post', '/pagos', {}],
      ['put', '/escuela', { nombre: 'Cambiada', telefono: null, mail: null, direccion: null, colorPrimario: null, colorSecundario: null }],
      ['put', '/escuela/cobro', { diaVencimiento: 5, descuentoHermanos: 0, recargos: [{ porcentaje: 5, dia: null }] }],
      ['put', '/escuela/logo'],
      ['put', '/escuela/disciplinas', { disciplinas: [] }],
      ['put', '/formas-pago/1', { habilitada: false }],
      ['post', '/administradores', { nombre: 'A', apellido: 'B', mail: 'a@b.test' }],
      ['post', '/administradores/2/baja'],
      ['post', '/plataforma/escuelas/1/baja'],
      ['post', ENTRAR],
      ['put', '/sesion/contrasena', { actual: 'demo1234', nueva: 'otra-clave-1' }],
    ];
    for (const [metodo, ruta, cuerpo] of intentos) {
      expect((await soporte.pedir(metodo, ruta, cuerpo)).body, `${metodo} ${ruta}`).toMatchObject({ status: 403, codigo: 'RN-43' });
    }
    expect(await foto()).toEqual(antes);
  });

  it.each([
    ['cerrar la sesión', () => soporte.pedir('delete', '/sesion')],
    ['la baja de la escuela', async () => (await otro()).pedir('post', '/plataforma/escuelas/1/baja')],
    ['ingresar de nuevo en el mismo navegador', () => soporte.ingresar(SUPERADMIN_DE_PRUEBA)],
  ] as [string, () => Promise<Response>][])('%s también registra la salida', async (_, terminar) => {
    await soporte.pedir('post', ENTRAR);
    expect((await terminar()).status).toBeLessThan(300);
    expect((await accesos(await otro())).datos[0]?.fin).not.toBeNull();
  });

  it('si la sesión vence, la salida es la hora en que dejó de servir', async () => {
    await soporte.pedir('post', ENTRAR);
    const { rows } = await prueba.dueno.query<{ limite: Date }>(`select ultima_actividad + interval '30 minutes' as limite from sesion where escuela_id = 1`);
    // Se mira sin que nadie haya borrado la sesión vencida.
    const plataforma = await otro();
    await prueba.dueno.query(`update sesion set vence_en = vence_en + interval '1 day', ultima_actividad = ultima_actividad + interval '2 hours' where escuela_id is null`);
    prueba.avanzarHoras(2);
    expect((await accesos(plataforma)).datos[0]?.fin).toBe(rows[0]?.limite.toISOString());
    expect((await soporte.pedir('get', '/escuela')).status).toBe(401);
  });

  it('no alarga las 8 horas de la sesión', async () => {
    const vence = async (): Promise<unknown> => (await prueba.dueno.query('select vence_en from sesion')).rows[0];
    const inicial = await vence();
    prueba.avanzarHoras(0.4);
    await soporte.pedir('post', ENTRAR);
    expect(await vence()).toEqual(inicial);
    await soporte.pedir('delete', '/plataforma/soporte');
    expect(await vence()).toEqual(inicial);
  });

  it('solo el superadministrador, y solo a una escuela activa que exista', async () => {
    const admin = new Navegador(prueba.app);
    await admin.ingresar(ADMIN_DE_PRUEBA);
    expect((await admin.pedir('post', ENTRAR)).status).toBe(403);
    expect((await admin.pedir('delete', '/plataforma/soporte')).status).toBe(403);
    expect((await admin.pedir('get', '/plataforma/accesos-soporte')).status).toBe(403);
    expect((await soporte.pedir('post', '/plataforma/escuelas/999/soporte')).status).toBe(404);
    await soporte.pedir('post', '/plataforma/escuelas/1/baja');
    expect((await soporte.pedir('post', ENTRAR)).status).toBe(409);
    expect((await accesos()).total).toBe(0);
  });
});
