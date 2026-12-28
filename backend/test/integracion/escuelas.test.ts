import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { CONFIGURACION } from '../../src/comun/configuracion.js';
import { RelojDeNegocio } from '../../src/comun/reloj-de-negocio.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { CorreoService, type Mensaje } from '../../src/correo/correo.service.js';
import type { DetalleDeEscuela, EscuelaCreada, ListadoDeEscuelas } from '../../src/plataforma/escuelas.esquemas.js';
import { type BaseDePrueba, levantarBase } from './base-de-prueba.js';
import { ADMIN_DE_PRUEBA, Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #55 (CU-22, RN-41, RN-42) y duración de la invitación (RN-38).
const RUTA = '/plataforma/escuelas';
const CLAVE = 'clave-del-club-1';
const HORA = 60;

describe('escuelas desde la plataforma (#55)', () => {
  let base: BaseDePrueba;
  let app: INestApplication<App>;
  let dueno: Client;
  let soporte: Navegador;
  let ahora: Date;
  let enviados: Mensaje[] = [];
  let correoCaido = false;
  let numero = 0;

  beforeAll(async () => {
    base = await levantarBase();
    dueno = new Client({ connectionString: base.urlDueno });
    await dueno.connect();
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIGURACION)
      .useValue({ entorno: 'produccion', urlBaseDeDatos: base.urlApp, urlDeLaApp: 'https://app.ejemplo.test' })
      .overrideProvider(RelojDeNegocio)
      .useValue(new RelojDeNegocio(() => ahora))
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
    ahora = new Date('2027-03-10T15:00:00Z');
    enviados = [];
    correoCaido = false;
    numero++;
    await ingresarSoporte();
  });

  async function ingresarSoporte(): Promise<void> {
    soporte = new Navegador(app);
    expect((await soporte.ingresar(SUPERADMIN_DE_PRUEBA)).status).toBe(201);
  }
  const avanzar = (minutos: number): void => {
    ahora = new Date(ahora.getTime() + minutos * 60_000);
  };
  const nueva = (cambios: object = {}): { nombre: string; codigo: string; administrador: { nombre: string; apellido: string; mail: string } } => ({
    nombre: `Club ${numero}`,
    codigo: `club-${numero}`,
    administrador: { nombre: 'Ana', apellido: 'Ejemplo', mail: `ana${numero}@club.test` },
    ...cambios,
  });
  async function crear(cambios: object = {}): Promise<DetalleDeEscuela> {
    const respuesta = await soporte.pedir('post', RUTA, nueva(cambios));
    expect(respuesta.status).toBe(201);
    return (respuesta.body as EscuelaCreada).escuela;
  }
  const usarInvitacion = (): ReturnType<Navegador['pedir']> =>
    new Navegador(app).pedir('put', `/publico/restablecimientos-contrasena/${enviados[0]?.boton?.direccion.split('/').at(-1)}`, { contrasena: CLAVE });
  async function administrador(): Promise<Navegador> {
    expect((await usarInvitacion()).status).toBe(204);
    const ana = new Navegador(app);
    expect((await ana.ingresar({ mail: `ana${numero}@club.test`, contrasena: CLAVE })).status).toBe(201);
    return ana;
  }
  const cantidad = async (tabla: string): Promise<number> => Number((await dueno.query<{ n: string }>(`select count(*) as n from ${tabla}`)).rows[0]?.n);

  describe('alta', () => {
    it('crea la escuela y su administrador, que elige su contraseña con la invitación y ya puede configurarla', async () => {
      const respuesta = await soporte.pedir('post', RUTA, nueva());
      expect(respuesta.status).toBe(201);
      expect(respuesta.body).toEqual({
        mailEnviado: true,
        escuela: {
          id: expect.any(String) as string, codigo: `club-${numero}`, nombre: `Club ${numero}`, estado: 'activa', fechaAlta: '2027-03-10',
          fechaBaja: null, fechaLimite: null, telefono: null, mail: null, direccion: null, puedeReactivarse: false,
          fechaAnonimizacion: null,
        },
      });
      expect(enviados).toMatchObject([{ para: `ana${numero}@club.test`, asunto: 'Te invitaron a SportGestor' }]);

      const ana = await administrador();
      expect((await ana.pedir('get', '/sesion')).body).toMatchObject({ usuario: 'Ana Ejemplo', rol: 'admin', escuela: { codigo: `club-${numero}` } });
      expect((await ana.pedir('get', '/escuela')).body).toMatchObject({ diaVencimiento: 10, descuentoHermanos: 0, recargos: [{ porcentaje: 10, dia: null }] });
      const { formasPago } = (await ana.pedir('get', '/formas-pago')).body as { formasPago: { nombre: string; habilitada: boolean }[] };
      expect(formasPago.filter((f) => f.habilitada).map((f) => f.nombre)).toEqual(['Efectivo', 'Transferencia']);
      expect((await ana.pedir('get', '/copia-escuela')).body).toMatchObject({ alumnos: [] });
    });

    it('la invitación sirve a las 47 horas y no a las 49', async () => {
      await crear();
      avanzar(49 * HORA);
      expect((await usarInvitacion()).status).toBe(404);
      avanzar(-2 * HORA);
      expect((await usarInvitacion()).status).toBe(204);
    });

    it('si algo falla no queda nada a medias', async () => {
      const antes = [await cantidad('escuela'), await cantidad('usuario'), await cantidad('configuracion')];
      const rechazos = [
        await soporte.pedir('post', RUTA, nueva({ codigo: 'escuela-demo' })),
        await soporte.pedir('post', RUTA, nueva({ administrador: { ...nueva().administrador, mail: SUPERADMIN_DE_PRUEBA.mail.toUpperCase() } })),
      ];
      expect(rechazos.map((r) => r.status)).toEqual([409, 409]);
      expect([await cantidad('escuela'), await cantidad('usuario'), await cantidad('configuracion')]).toEqual(antes);
      expect(enviados).toEqual([]);
    });

    it('dos altas iguales a la vez: entra una sola', async () => {
      const respuestas = await Promise.all([soporte.pedir('post', RUTA, nueva()), soporte.pedir('post', RUTA, nueva())]);
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
    });

    it('si la persona ya administra otra escuela, usa la misma cuenta', async () => {
      const usuarios = await cantidad('usuario');
      await crear({ administrador: { nombre: 'X', apellido: 'X', mail: 'ADMIN@escuela-demo.test' } });
      expect(await cantidad('usuario')).toBe(usuarios);
      expect(enviados).toMatchObject([{ para: ADMIN_DE_PRUEBA.mail, asunto: 'Administrás una escuela nueva en SportGestor' }]);
      const admin = new Navegador(app);
      await admin.ingresar();
      expect((await admin.pedir('get', '/sesion')).body).toMatchObject({ escuela: null, puedeCambiarDeEscuela: true });
    });

    it('si el mail no sale, la escuela queda creada y lo avisa', async () => {
      correoCaido = true;
      const respuesta = await soporte.pedir('post', RUTA, nueva());
      expect(respuesta.status).toBe(201);
      expect(respuesta.body).toMatchObject({ mailEnviado: false });
    });

    it.each([{ nombre: '' }, { codigo: 'Con Espacios' }, { codigo: 'ab' }, { administrador: { nombre: 'Ana', apellido: 'E', mail: 'no-es-mail' } }])(
      'rechaza datos inválidos: %j',
      async (cambio) => {
        expect((await soporte.pedir('post', RUTA, nueva(cambio))).status).toBe(400);
      },
    );
  });

  describe('baja y reactivación', () => {
    it('la baja cierra las sesiones y nadie de la escuela puede entrar; al reactivarla vuelve con sus datos', async () => {
      const { id } = await crear();
      const ana = await administrador();
      const credenciales = { mail: `ana${numero}@club.test`, contrasena: CLAVE };
      expect((await soporte.pedir('put', `${RUTA}/${id}`, { nombre: 'Club Renombrado', telefono: '123', mail: null, direccion: null })).status).toBe(200);

      const baja = await soporte.pedir('post', `${RUTA}/${id}/baja`);
      expect(baja.status).toBe(200);
      expect(baja.body).toMatchObject({ estado: 'baja', fechaBaja: '2027-03-10', fechaLimite: '2027-09-10', puedeReactivarse: true });
      expect(await dueno.query('select 1 from sesion where escuela_id = $1', [id])).toMatchObject({ rowCount: 0 });
      expect((await ana.pedir('get', '/sesion')).status).toBe(401);
      expect((await new Navegador(app).ingresar(credenciales)).status).toBe(403);
      expect((await soporte.pedir('post', `${RUTA}/${id}/baja`)).status).toBe(409);

      const reactivada = await soporte.pedir('post', `${RUTA}/${id}/reactivacion`);
      expect(reactivada.body).toMatchObject({ estado: 'activa', nombre: 'Club Renombrado', telefono: '123', fechaBaja: null, fechaLimite: null });
      expect((await new Navegador(app).ingresar(credenciales)).status).toBe(201);
      expect((await soporte.pedir('post', `${RUTA}/${id}/reactivacion`)).status).toBe(409);

      const { rows } = await dueno.query<{ accion: string }>('select accion, usuario_id from auditoria where entidad = $1 and entidad_id = $2 order by id', ['escuela', id]);
      expect(rows).toEqual(['crear', 'modificar_datos', 'dar_de_baja', 'reactivar'].map((accion) => ({ accion, usuario_id: '1' })));
    });

    it('se puede reactivar hasta el día anterior al límite', async () => {
      const { id } = await crear();
      await soporte.pedir('post', `${RUTA}/${id}/baja`);
      ahora = new Date('2027-09-10T15:00:00Z');
      await ingresarSoporte();
      expect((await soporte.pedir('get', `${RUTA}/${id}`)).body).toMatchObject({ puedeReactivarse: false });
      expect((await soporte.pedir('post', `${RUTA}/${id}/reactivacion`)).body).toMatchObject({ status: 422, codigo: 'RN-42' });
      ahora = new Date('2027-09-10T02:00:00Z'); // En Argentina todavía es 9.
      await ingresarSoporte();
      expect((await soporte.pedir('post', `${RUTA}/${id}/reactivacion`)).status).toBe(200);
    });
  });

  it('lista por nombre, con filtro por estado y paginación', async () => {
    const { id } = await crear({ nombre: 'AAA primera' });
    await soporte.pedir('post', `${RUTA}/${id}/baja`);
    const listar = async (filtro: string): Promise<ListadoDeEscuelas> => (await soporte.pedir('get', `${RUTA}${filtro}`)).body as ListadoDeEscuelas;
    const todas = await listar('');
    expect(todas.datos[0]).toMatchObject({ id, estado: 'baja', fechaLimite: '2027-09-10' });
    expect(todas).toMatchObject({ pagina: 0, tamano: 50, total: todas.datos.length });
    expect((await listar('?estado=baja')).datos.every((e) => e.estado === 'baja')).toBe(true);
    expect((await listar('?estado=activa')).datos.map((e) => e.id)).not.toContain(id);
    expect(await listar('?tamano=1&pagina=1')).toMatchObject({ datos: [{ id: todas.datos[1]?.id }], total: todas.total });
    expect((await soporte.pedir('get', `${RUTA}?estado=otra`)).status).toBe(400);
  });

  it('un administrador de escuela no puede entrar a la plataforma, y una escuela que no existe da 404', async () => {
    const admin = new Navegador(app);
    await admin.ingresar(ADMIN_DE_PRUEBA, 'escuela-demo');
    for (const [metodo, ruta] of [['get', ''], ['post', ''], ['get', '/1'], ['put', '/1'], ['post', '/1/baja'], ['post', '/1/reactivacion']] as const) {
      expect((await admin.pedir(metodo, `${RUTA}${ruta}`)).status, `${metodo} ${ruta}`).toBe(403);
    }
    for (const id of ['99999', 'abc', '0']) expect((await soporte.pedir('get', `${RUTA}/${id}`)).status).toBe(404);
  });
});
