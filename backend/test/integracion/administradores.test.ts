import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Administradores, AltaDeAdministrador } from '../../src/administradores/administradores.esquemas.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { ADMIN_DE_PRUEBA, Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #51 (CU-21, RN-38). La escuela 1 es la de los datos ficticios; la 2 se crea acá.
const RUTA = '/administradores';
const CLAVE = 'clave-de-ana-1';
const ADMIN = '2';

describe('administradores de la escuela (#51)', () => {
  let prueba: AplicacionDePrueba;
  let admin: Navegador;
  let numero = 0;
  let mail = '';

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar();
    await prueba.dueno.query(`
      insert into escuela (nombre, codigo, estado, fecha_alta) values ('Club Vecino', 'club-vecino', 'activa', '2027-01-01');
      insert into configuracion (escuela_id, dia_vencimiento, descuento_hermanos) values (2, 5, 0);`);
  });
  afterAll(() => prueba?.detener());

  beforeEach(async () => {
    prueba.reiniciar();
    mail = `ana${++numero}@club.test`;
    await prueba.dueno.query(`delete from usuario_escuela; insert into usuario_escuela values (2, 1, 'activo', current_date);
      update escuela set estado = 'activa', fecha_alta = '2026-01-01', fecha_baja = null; delete from sesion;`);
    admin = new Navegador(prueba.app);
    expect((await admin.ingresar()).status).toBe(201);
  });

  const alta = (navegador = admin, para = mail): Promise<Response> => navegador.pedir('post', RUTA, { nombre: 'Ana', apellido: 'Ejemplo', mail: para });
  const listado = async (navegador = admin): Promise<Administradores['administradores']> =>
    ((await navegador.pedir('get', RUTA)).body as Administradores).administradores;
  const elegirContrasena = (token: string): Promise<Response> =>
    new Navegador(prueba.app).pedir('put', `/publico/restablecimientos-contrasena/${token}`, { contrasena: CLAVE });
  const idDe = async (para = mail): Promise<string> => (await listado()).find((a) => a.mail === para)?.id ?? '';

  /** Da de alta a Ana, que elige su contraseña e ingresa. */
  async function conAna(): Promise<{ ana: Navegador; id: string }> {
    expect((await alta()).status).toBe(201);
    expect((await elegirContrasena(prueba.tokenPara(mail))).status).toBe(204);
    const ana = new Navegador(prueba.app);
    expect((await ana.ingresar({ mail, contrasena: CLAVE })).status).toBe(201);
    return { ana, id: await idDe() };
  }

  describe('alta', () => {
    it('un mail nuevo recibe la invitación y figura como invitado hasta elegir su contraseña', async () => {
      const respuesta = await alta();
      expect(respuesta.status).toBe(201);
      const { administradores, ...resto } = respuesta.body as AltaDeAdministrador;
      expect(resto).toEqual({ yaTeniaCuenta: false, mailEnviado: true });
      expect(administradores.find((a) => a.mail === mail)).toMatchObject({ nombre: 'Ana', apellido: 'Ejemplo', estado: 'invitado', invitacionVencida: false });
      expect(prueba.enviados).toMatchObject([{ para: mail, asunto: 'Te invitaron a SportGestor' }]);

      expect((await elegirContrasena(prueba.tokenPara(mail))).status).toBe(204);
      expect((await listado()).find((a) => a.mail === mail)).toMatchObject({ estado: 'activo', invitacionVencida: false });
      expect(await prueba.acciones('usuario', await idDe())).toContainEqual({ accion: 'dar_de_alta_administrador', usuario_id: ADMIN, escuela_id: '1' });
    });

    it('quien ya administra otra escuela suma esta, conserva su contraseña y recibe un aviso', async () => {
      await prueba.dueno.query('insert into usuario_escuela select id, 2, $1, current_date from usuario where id = 2', ['activo']);
      await prueba.dueno.query('delete from usuario_escuela where usuario_id = 2 and escuela_id = 1');
      const vecino = new Navegador(prueba.app);
      await vecino.ingresar();
      const { ana } = await (async () => {
        expect((await alta(vecino)).status).toBe(201);
        await elegirContrasena(prueba.tokenPara(mail));
        const navegador = new Navegador(prueba.app);
        await navegador.ingresar({ mail, contrasena: CLAVE });
        return { ana: navegador };
      })();
      // El superadministrador la suma a la escuela 1.
      const soporte = new Navegador(prueba.app);
      await soporte.ingresar(SUPERADMIN_DE_PRUEBA);
      prueba.enviados = [];
      const respuesta = await soporte.pedir('post', '/plataforma/escuelas/1/administradores', { nombre: 'Otro', apellido: 'Nombre', mail: mail.toUpperCase() });
      expect(respuesta.body).toMatchObject({ yaTeniaCuenta: true, administradores: [{ mail, nombre: 'Ana', estado: 'activo' }] });
      expect(prueba.enviados).toMatchObject([{ para: mail, asunto: 'Administrás una escuela nueva en SportGestor' }]);
      expect((await ana.pedir('get', '/sesion/escuelas')).body).toMatchObject({ escuelas: [{ codigo: 'club-vecino' }, { codigo: 'escuela-demo' }] });
      expect((await new Navegador(prueba.app).ingresar({ mail, contrasena: CLAVE })).status).toBe(201);
    });

    it('rechaza a quien ya administra la escuela, al superadministrador y los datos inválidos', async () => {
      expect((await alta(admin, ADMIN_DE_PRUEBA.mail)).status).toBe(409);
      expect((await alta(admin, SUPERADMIN_DE_PRUEBA.mail)).status).toBe(409);
      expect((await alta(admin, 'no-es-mail')).status).toBe(400);
      expect(prueba.enviados).toEqual([]);
    });

    it('dos altas iguales a la vez: entra una sola', async () => {
      const respuestas = await Promise.all([alta(), alta()]);
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
    });

    it('si el mail no sale, el alta vale y lo avisa', async () => {
      prueba.correoCaido = true;
      const respuesta = await alta();
      expect(respuesta.status).toBe(201);
      expect(respuesta.body).toMatchObject({ mailEnviado: false });
    });
  });

  describe('invitación', () => {
    it('vencida a las 48 horas, se reenvía y la anterior no sirve', async () => {
      await alta();
      const anterior = prueba.tokenPara(mail);
      prueba.avanzarHoras(49);
      await admin.ingresar();
      expect((await listado()).find((a) => a.mail === mail)).toMatchObject({ estado: 'invitado', invitacionVencida: true });
      expect((await elegirContrasena(anterior)).status).toBe(404);

      const reenvio = await admin.pedir('post', `${RUTA}/${await idDe()}/invitacion`);
      expect(reenvio.status).toBe(200);
      expect((reenvio.body as Administradores).administradores.find((a) => a.mail === mail)).toMatchObject({ invitacionVencida: false });
      expect((await elegirContrasena(prueba.tokenPara(mail))).status).toBe(204);
    });

    it('al reenviarla sin que venza, la anterior también deja de servir', async () => {
      await alta();
      const anterior = prueba.tokenPara(mail);
      await admin.pedir('post', `${RUTA}/${await idDe()}/invitacion`);
      expect((await elegirContrasena(anterior)).status).toBe(404);
    });

    it('hasta 3 por hora, contando la primera', async () => {
      await alta();
      const ruta = `${RUTA}/${await idDe()}/invitacion`;
      const respuestas = [await admin.pedir('post', ruta), await admin.pedir('post', ruta), await admin.pedir('post', ruta)];
      expect(respuestas.map((r) => r.status)).toEqual([200, 200, 422]);
      expect(prueba.enviados).toHaveLength(3);
    });

    it('no se reenvía a quien ya eligió su contraseña ni a alguien de otra escuela', async () => {
      expect((await admin.pedir('post', `${RUTA}/${ADMIN}/invitacion`)).status).toBe(409);
      expect((await admin.pedir('post', `${RUTA}/1/invitacion`)).status).toBe(404);
      expect((await admin.pedir('post', `${RUTA}/abc/invitacion`)).status).toBe(404);
    });

    it('si el mail no sale responde 503', async () => {
      await alta();
      prueba.correoCaido = true;
      expect((await admin.pedir('post', `${RUTA}/${await idDe()}/invitacion`)).status).toBe(503);
    });
  });

  describe('baja', () => {
    it('cierra sus sesiones en esta escuela y conserva el acceso a las demás', async () => {
      const { ana, id } = await conAna();
      await prueba.dueno.query('insert into usuario_escuela values ($1, 2, $2, current_date)', [id, 'activo']);
      const anaEnVecino = new Navegador(prueba.app);
      await anaEnVecino.ingresar({ mail, contrasena: CLAVE }, 'club-vecino');

      const baja = await admin.pedir('post', `${RUTA}/${id}/baja`);
      expect(baja.status).toBe(200);
      expect((baja.body as Administradores).administradores.at(-1)).toMatchObject({ id, estado: 'baja' });
      expect((await ana.pedir('get', '/sesion')).status).toBe(401);
      expect((await anaEnVecino.pedir('get', '/sesion')).body).toMatchObject({ escuela: { codigo: 'club-vecino' }, puedeCambiarDeEscuela: false });
      expect((await anaEnVecino.pedir('post', '/sesion', { escuela: 'escuela-demo' })).status).toBe(404);
      expect(await prueba.acciones('usuario', id)).toContainEqual({ accion: 'dar_de_baja_administrador', usuario_id: ADMIN, escuela_id: '1' });

      expect((await admin.pedir('post', `${RUTA}/${id}/baja`)).status).toBe(409);
      expect((await alta()).body).toMatchObject({ yaTeniaCuenta: true });
      expect((await listado()).find((a) => a.id === id)).toMatchObject({ estado: 'activo' });
    });

    it('rechaza la del último activo (RN-38), aunque haya invitados que todavía no entraron', async () => {
      expect((await admin.pedir('post', `${RUTA}/${ADMIN}/baja`)).body).toMatchObject({ status: 422, codigo: 'RN-38' });
      await alta();
      expect((await admin.pedir('post', `${RUTA}/${ADMIN}/baja`)).body).toMatchObject({ status: 422, codigo: 'RN-38' });
      expect((await admin.pedir('post', `${RUTA}/${await idDe()}/baja`)).status).toBe(200);
    });

    it('si los dos últimos se dan de baja a la vez, queda uno', async () => {
      const { ana, id } = await conAna();
      const respuestas = await Promise.all([admin.pedir('post', `${RUTA}/${id}/baja`), ana.pedir('post', `${RUTA}/${ADMIN}/baja`)]);
      expect(respuestas.filter((r) => r.status === 200)).toHaveLength(1);
      const { rows } = await prueba.dueno.query(`select 1 from usuario_escuela where escuela_id = 1 and estado = 'activo'`);
      expect(rows).toHaveLength(1);
    });
  });

  it('cada escuela ve solo los suyos, y la plataforma los de cualquiera', async () => {
    await prueba.dueno.query('insert into usuario_escuela values (1, 2, $1, current_date)', ['activo']);
    expect((await listado()).map((a) => a.id)).toEqual([ADMIN]);
    expect((await admin.pedir('post', `${RUTA}/1/baja`)).status).toBe(404);
    expect((await admin.pedir('get', '/plataforma/escuelas/2/administradores')).status).toBe(403);
    const soporte = new Navegador(prueba.app);
    await soporte.ingresar(SUPERADMIN_DE_PRUEBA);
    expect((await soporte.pedir('get', RUTA)).status).toBe(403);
    expect((await soporte.pedir('get', '/plataforma/escuelas/2/administradores')).body).toMatchObject({ administradores: [{ id: '1' }] });
    expect((await soporte.pedir('get', '/plataforma/escuelas/999/administradores')).status).toBe(404);
  });

  it('a una escuela dada de baja no se le suman administradores', async () => {
    const soporte = new Navegador(prueba.app);
    await soporte.ingresar(SUPERADMIN_DE_PRUEBA);
    await soporte.pedir('post', '/plataforma/escuelas/2/baja');
    expect((await soporte.pedir('post', '/plataforma/escuelas/2/administradores', { nombre: 'A', apellido: 'B', mail })).status).toBe(409);
  });
});
