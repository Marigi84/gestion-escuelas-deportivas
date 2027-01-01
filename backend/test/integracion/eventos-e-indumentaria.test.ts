import { randomUUID } from 'node:crypto';
import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Evento, Inscripcion, ListadoDeEventos, ListadoDeInscripciones } from '../../src/eventos/eventos.esquemas.js';
import type { ListadoDePedidos, Pedido } from '../../src/indumentaria/pedidos.esquemas.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #77, #78 y #79 (CU-13, CU-14) con los datos ficticios de la escuela 1: el evento 1 (Tomás y Camila, que
// pagó una seña), el pedido 1 (Mía) y Lucas dado de baja. Cada prueba empieza con esos datos, el 5 de abril de 2027.
const [TOMAS, JULIA, BRUNO, CAMILA, LUCAS, MIA] = ['1', '2', '3', '4', '5', '6'];
const MOTIVO = { motivo: 'No va a poder ir' };

describe('eventos e indumentaria (#77, #78, #79)', () => {
  let prueba: AplicacionDePrueba;
  let admin: Navegador;

  const ingresar = async (): Promise<Navegador> => {
    const navegador = new Navegador(prueba.app);
    expect((await navegador.ingresar()).status).toBe(201);
    return navegador;
  };
  const sql = async <Fila extends object = Record<string, unknown>>(consulta: string, valores: unknown[] = []): Promise<Fila[]> =>
    (await prueba.dueno.query<Fila>(consulta, valores)).rows;
  const error = (respuesta: Response): [number, string] => [respuesta.status, (respuesta.body as { detail: string }).detail];
  const codigo = (respuesta: Response): [number, string] => [respuesta.status, (respuesta.body as { codigo: string }).codigo];

  const CAMPAMENTO = { nombre: 'Campamento', fecha: '2027-07-10', descripcion: 'Dos noches', precio: '40000' };
  const crear = async (cambios: object = {}): Promise<Evento> => {
    const respuesta = await admin.pedir('post', '/eventos', { ...CAMPAMENTO, ...cambios });
    expect(respuesta.status).toBe(201);
    return respuesta.body as Evento;
  };
  const anotar = (evento: string, alumnoId: string, quien = admin): Promise<Response> => quien.pedir('post', `/eventos/${evento}/inscripciones`, { alumnoId });
  const anularInscripcion = (evento: string, id: string): Promise<Response> => admin.pedir('post', `/eventos/${evento}/inscripciones/${id}/anulacion`, MOTIVO);
  const participantes = async (evento: string, filtros = ''): Promise<ListadoDeInscripciones> =>
    (await admin.pedir('get', `/eventos/${evento}/inscripciones?${filtros}`)).body as ListadoDeInscripciones;
  const deuda = async (alumno: string, concepto: 'evento' | 'indumentaria' | 'cuotas'): Promise<number> =>
    Number((await sql<{ total: string }>('select coalesce(sum(saldo), 0) as total from v_deuda where alumno_id = $1 and concepto = $2', [alumno, concepto]))[0]!.total);

  const nuevoPedido = (cambios: object = {}): object => ({ clave: randomUUID(), alumnoId: TOMAS, fecha: '2027-04-05', importe: '18000', descripcion: 'Camiseta talle 12', ...cambios });
  const registrar = (cuerpo: object, quien = admin): Promise<Response> => quien.pedir('post', '/pedidos-indumentaria', cuerpo);
  const pedidos = async (filtros = ''): Promise<ListadoDePedidos> => (await admin.pedir('get', `/pedidos-indumentaria?${filtros}`)).body as ListadoDePedidos;
  const anularPedido = (id: string): Promise<Response> => admin.pedir('post', `/pedidos-indumentaria/${id}/anulacion`, MOTIVO);

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar();
  });
  afterAll(() => prueba?.detener());
  beforeEach(async () => {
    await prueba.dueno.query(`
      delete from imputacion where pedido_indumentaria_id is not null or inscripcion_evento_id > 2;
      delete from pedido_indumentaria where id > 1;
      delete from inscripcion_evento where id > 2;
      delete from evento where id > 1;
      update inscripcion_evento set estado = 'vigente', anulada_por = null, anulada_en = null, motivo_anulacion = null;
      update pedido_indumentaria set estado = 'vigente', anulado_por = null, anulado_en = null, motivo_anulacion = null;
      delete from sesion;`);
    prueba.adelanto = new Date('2027-04-05T12:00:00-03:00').getTime() - Date.now();
    admin = await ingresar();
  });

  describe('eventos (#77, RN-55, RN-56)', () => {
    it('crea un evento con descripción opcional y precio que puede ser cero', async () => {
      const gratis = await crear({ nombre: ' Clínica abierta ', descripcion: undefined, precio: '0' });
      expect(gratis).toMatchObject({ nombre: 'Clínica abierta', fecha: '2027-07-10', descripcion: null, precio: '0.00', anotados: 0 });
      expect((await anotar(gratis.id, TOMAS)).body).toMatchObject({ precio: '0.00', saldo: '0.00' });
      expect((await prueba.acciones('evento', gratis.id)).map(({ accion }) => accion)).toEqual(['crear_evento']);
      for (const cambios of [{ nombre: '  ' }, { precio: '-1' }, { fecha: '2027-02-30' }, { descripcion: 'x'.repeat(501) }]) {
        expect((await admin.pedir('post', '/eventos', { ...CAMPAMENTO, ...cambios })).status).toBe(400);
      }
    });

    it('lista del más nuevo al más viejo, con los anotados vigentes y filtro por fechas', async () => {
      const { id } = await crear();
      await anotar(id, TOMAS);
      const { id: deJulia } = (await anotar(id, JULIA)).body as Inscripcion;
      await anularInscripcion(id, deJulia);
      const todos = (await admin.pedir('get', '/eventos')).body as ListadoDeEventos;
      expect(todos.datos.map(({ nombre, anotados }) => [nombre, anotados])).toEqual([['Campamento', 1], ['Torneo de otoño', 2]]);
      expect((await admin.pedir('get', '/eventos?desde=2027-04-18&hasta=2027-04-18')).body).toMatchObject({ total: 1, datos: [{ nombre: 'Torneo de otoño' }] });
      expect((await admin.pedir('get', '/eventos?desde=mañana')).status).toBe(400);
      expect((await admin.pedir('get', `/eventos/${id}`)).body).toMatchObject({ precio: '40000.00', anotados: 1 });
    });

    it('al cambiar el precio, los ya anotados conservan el suyo', async () => {
      const { id } = await crear();
      await anotar(id, TOMAS);
      const cambios = { ...CAMPAMENTO, precio: '50000', precioAnterior: '40000' };
      const respuesta = await admin.pedir('put', `/eventos/${id}`, cambios);
      expect(respuesta.body).toMatchObject({ precio: '50000.00', anotados: 1 });
      await anotar(id, JULIA);
      expect((await participantes(id)).datos.map(({ alumno, precio }) => [alumno.nombre, precio])).toEqual([['Julia', '50000.00'], ['Tomás', '40000.00']]);
      expect([await deuda(JULIA, 'evento'), await deuda(TOMAS, 'evento')]).toEqual([50000, 15000 + 40000]);
      // El precio que se mostró quedó viejo.
      expect(error(await admin.pedir('put', `/eventos/${id}`, cambios))).toEqual([409, 'El precio del evento cambió mientras tanto. Revisalo de nuevo.']);
      expect((await prueba.acciones('evento', id)).map(({ accion }) => accion)).toEqual(['crear_evento', 'modificar_evento']);
      // Guardar sin cambios no deja rastro.
      expect((await admin.pedir('put', `/eventos/${id}`, { ...cambios, precioAnterior: '50000' })).status).toBe(200);
      expect(await prueba.acciones('evento', id)).toHaveLength(2);
      expect((await admin.pedir('put', '/eventos/999999', cambios)).status).toBe(404);
    });
  });

  describe('inscripciones (#78)', () => {
    it('anotar genera la deuda una sola vez, también con dos envíos a la vez', async () => {
      const { id } = await crear();
      const respuestas = await Promise.all([anotar(id, BRUNO), anotar(id, BRUNO, await ingresar())]);
      expect(respuestas.map(({ status }) => status).sort()).toEqual([201, 409]);
      expect(error(await anotar(id, BRUNO))).toEqual([409, 'El alumno ya está anotado en este evento.']);
      const { total, datos } = await participantes(id);
      expect(total).toBe(1);
      expect(datos[0]).toMatchObject({ alumno: { id: BRUNO }, categoria: 2015, precio: '40000.00', pagado: '0.00', saldo: '40000.00', estado: 'vigente', anulacion: null });
      expect(datos[0]!.inscriptaEn).toMatch(/^2027-04-05T15:/);
      expect(await deuda(BRUNO, 'evento')).toBe(40000);
      expect((await prueba.acciones('inscripcion_evento', datos[0]!.id)).map(({ accion }) => accion)).toEqual(['anotar_alumno']);
    });

    it('anulada con motivo deja de deber, queda en el historial y se lo puede anotar de nuevo', async () => {
      const { id } = await crear();
      const inscripcion = (await anotar(id, BRUNO)).body as Inscripcion;
      expect((await admin.pedir('post', `/eventos/${id}/inscripciones/${inscripcion.id}/anulacion`, { motivo: ' ' })).status).toBe(400);
      const respuesta = await anularInscripcion(id, inscripcion.id);
      expect(respuesta.status).toBe(200);
      expect(respuesta.body).toMatchObject({ estado: 'anulada', saldo: '0.00', anulacion: { por: 'admin@escuela-demo.test', motivo: MOTIVO.motivo } });
      expect(await deuda(BRUNO, 'evento')).toBe(0);
      expect(error(await anularInscripcion(id, inscripcion.id))).toEqual([409, 'La inscripción ya está anulada.']);
      expect((await anotar(id, BRUNO)).status).toBe(201);
      expect((await participantes(id)).total).toBe(2);
      expect((await participantes(id, 'estado=vigente')).total).toBe(1);
      expect((await participantes(id, 'estado=anulada')).total).toBe(1);
      expect((await prueba.acciones('inscripcion_evento', inscripcion.id)).map(({ accion }) => accion)).toEqual(['anotar_alumno', 'anular_inscripcion']);
    });

    it('muestra lo pagado, filtra por categoría y no deja anular una con pagos', async () => {
      expect((await participantes('1', 'categoria=2016')).datos).toMatchObject([{ alumno: { id: CAMILA }, pagado: '5000.00', saldo: '10000.00' }]);
      expect((await participantes('1')).total).toBe(2);
      const respuesta = await anularInscripcion('1', '2');
      expect(codigo(respuesta)).toEqual([422, 'RN-33']);
      expect(error(respuesta)[1]).toBe('Esta inscripción tiene pagos. Primero hay que anular el pago y después la inscripción.');
      expect((await participantes('1', 'estado=vigente')).total).toBe(2);
      // Una inscripción de otro evento no se anula por esta dirección.
      const { id } = await crear();
      expect((await anularInscripcion(id, '1')).status).toBe(404);
    });

    it('a un alumno de baja no se lo anota, pero su inscripción se puede anular', async () => {
      const { id } = await crear();
      expect(codigo(await anotar(id, LUCAS))).toEqual([422, 'RN-56']);
      const inscripcion = (await anotar(id, BRUNO)).body as Inscripcion;
      expect((await admin.pedir('post', `/alumnos/${BRUNO}/baja`, { motivo: 'Se mudó' })).status).toBe(200);
      try {
        expect((await anularInscripcion(id, inscripcion.id)).status).toBe(200);
      } finally {
        await sql('update permanencia set fecha_baja = null, motivo_baja = null, baja_por = null where alumno_id = $1', [BRUNO]);
      }
      expect((await anotar(id, '999')).status).toBe(404);
      expect((await anotar('999999', TOMAS)).status).toBe(404);
      expect((await anotar(id, 'abc')).status).toBe(400);
    });

    it('mientras se cambia el precio, quien se anota espera y queda con el nuevo', async () => {
      const { id } = await crear();
      await prueba.dueno.query('begin');
      await sql('update evento set precio = 45000 where id = $1', [id]);
      const inscripcion = anotar(id, TOMAS);
      try {
        await new Promise((listo) => setTimeout(listo, 500));
      } finally {
        await prueba.dueno.query('commit');
      }
      expect((await inscripcion).body).toMatchObject({ precio: '45000.00' });
    });
  });

  describe('pedidos de indumentaria (#79, RN-58)', () => {
    it('registra una deuda aparte de las cuotas', async () => {
      const antes = await deuda(TOMAS, 'cuotas');
      const respuesta = await registrar(nuevoPedido());
      expect(respuesta.status).toBe(201);
      const pedido = respuesta.body as Pedido;
      expect(pedido).toMatchObject({
        alumno: { id: TOMAS }, categoria: 2015, fecha: '2027-04-05', descripcion: 'Camiseta talle 12', importe: '18000.00', pagado: '0.00', saldo: '18000.00', estado: 'vigente', anulacion: null, pagos: [],
      });
      expect([await deuda(TOMAS, 'indumentaria'), await deuda(TOMAS, 'cuotas')]).toEqual([18000, antes]);
      expect(await sql("select to_char(pedido_en at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD HH24:MI') as en from pedido_indumentaria where id = $1", [pedido.id])).toEqual([{ en: '2027-04-05 12:00' }]);
      expect((await prueba.acciones('pedido_indumentaria', pedido.id)).map(({ accion }) => accion)).toEqual(['registrar_pedido']);
    });

    it('rechaza importe cero, fecha futura, descripción larga y un alumno de baja o que no existe', async () => {
      for (const cambios of [{ importe: '0' }, { descripcion: 'x'.repeat(201) }, { clave: 'una' }, { fecha: '2027-13-01' }]) {
        expect((await registrar(nuevoPedido(cambios))).status, JSON.stringify(cambios)).toBe(400);
      }
      expect(error(await registrar(nuevoPedido({ fecha: '2027-04-06' })))).toEqual([422, 'La fecha del pedido no puede ser futura.']);
      expect(codigo(await registrar(nuevoPedido({ alumnoId: LUCAS })))).toEqual([422, 'RN-58']);
      expect((await registrar(nuevoPedido({ alumnoId: '999' }))).status).toBe(404);
      expect((await pedidos()).total).toBe(1);
      expect((await registrar(nuevoPedido({ descripcion: undefined }))).body).toMatchObject({ descripcion: null });
    });

    it('enviado dos veces queda una sola vez', async () => {
      const cuerpo = nuevoPedido();
      const primero = await registrar(cuerpo);
      const segundo = await registrar(cuerpo);
      expect([primero.status, segundo.status]).toEqual([201, 200]);
      expect(segundo.body).toEqual(primero.body);
      expect((await pedidos()).total).toBe(2);
      expect((await prueba.acciones('pedido_indumentaria', (primero.body as Pedido).id))).toHaveLength(1);
      // El reintento sirve aunque mientras tanto lo hayan dado de baja.
      expect((await admin.pedir('post', `/alumnos/${TOMAS}/baja`, { motivo: 'Se mudó' })).status).toBe(200);
      try {
        expect((await registrar(cuerpo)).status).toBe(200);
      } finally {
        await sql('update permanencia set fecha_baja = null, motivo_baja = null, baja_por = null where alumno_id = $1', [TOMAS]);
      }
    });

    it('dos envíos simultáneos crean uno solo, y la misma clave con otros datos se rechaza', async () => {
      const cuerpo = nuevoPedido();
      const otro = await ingresar();
      const respuestas = await Promise.all([registrar(cuerpo), registrar(cuerpo, otro)]);
      expect(respuestas.map(({ status }) => status).sort()).toEqual([200, 201]);
      expect((await pedidos()).total).toBe(2);
      for (const cambios of [{ importe: '19000' }, { alumnoId: JULIA }, { fecha: '2027-04-04' }, { descripcion: null }]) {
        expect((await registrar({ ...cuerpo, ...cambios })).status, JSON.stringify(cambios)).toBe(409);
      }
      // Con alumnos distintos no comparten bloqueo: decide el índice único.
      const clave = randomUUID();
      const cruzados = await Promise.all([registrar(nuevoPedido({ clave })), registrar(nuevoPedido({ clave, alumnoId: JULIA }), otro)]);
      expect(cruzados.map(({ status }) => status).sort()).toEqual([201, 409]);
      expect((await pedidos()).total).toBe(3);
    });

    it('filtra por alumno, fechas y categoría, y muestra los pagos en el detalle', async () => {
      await registrar(nuevoPedido({ alumnoId: JULIA }));
      await sql(`insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, pedido_indumentaria_id)
                 select 1, id, now(), 5000, 'vigente', 1 from pago where concepto = 'evento' and alumno_id = 4 limit 1`);
      expect((await pedidos()).datos.map(({ alumno }) => alumno.id)).toEqual([JULIA, MIA]);
      expect((await pedidos('texto=mia')).datos).toMatchObject([{ fecha: '2027-03-05', importe: '25000.00', pagado: '5000.00', saldo: '20000.00' }]);
      expect((await pedidos('desde=2027-04-05&hasta=2027-04-05')).datos).toMatchObject([{ alumno: { id: JULIA } }]);
      expect((await pedidos('hasta=2027-03-05')).total).toBe(1);
      expect((await pedidos('categoria=2017')).datos).toMatchObject([{ alumno: { id: JULIA } }]);
      expect((await pedidos('categoria=2000')).total).toBe(0);
      expect((await admin.pedir('get', '/pedidos-indumentaria/1')).body).toMatchObject({ pagado: '5000.00', pagos: [{ fecha: '2027-03-04', formaDePago: 'Efectivo', importe: '5000.00' }] });
      // Con pagos no se anula.
      const respuesta = await anularPedido('1');
      expect(codigo(respuesta)).toEqual([422, 'RN-33']);
      expect(error(respuesta)[1]).toBe('Este pedido tiene pagos. Primero hay que anular el pago y después el pedido.');
      expect(await deuda(MIA, 'indumentaria')).toBe(20000);
    });

    it('anulado con motivo queda en el historial sin sumar deuda', async () => {
      const { id } = (await registrar(nuevoPedido())).body as Pedido;
      expect((await admin.pedir('post', `/pedidos-indumentaria/${id}/anulacion`, { motivo: '' })).status).toBe(400);
      const respuesta = await anularPedido(id);
      expect(respuesta.status).toBe(200);
      expect(respuesta.body).toMatchObject({ estado: 'anulado', saldo: '0.00', anulacion: { por: 'admin@escuela-demo.test', motivo: MOTIVO.motivo } });
      expect(await deuda(TOMAS, 'indumentaria')).toBe(0);
      expect((await pedidos()).total).toBe(2);
      expect(error(await anularPedido(id))).toEqual([409, 'El pedido ya está anulado.']);
      expect((await anularPedido('999999')).status).toBe(404);
      expect((await prueba.acciones('pedido_indumentaria', id)).map(({ accion }) => accion)).toEqual(['registrar_pedido', 'anular_pedido']);
    });
  });

  it('otra escuela recibe 404 y no ve nada', async () => {
    await prueba.dueno.query(`
      insert into escuela (nombre, codigo, estado, fecha_alta) values ('Club Vecino', 'club-vecino', 'activa', '2027-01-05');
      insert into configuracion (escuela_id, dia_vencimiento, descuento_hermanos) select id, 10, 0 from escuela where codigo = 'club-vecino';
      with u as (insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena)
        select 'vecino@escuela-demo.test', true, 'activo', false, contrasena_hash, 0, false from usuario where id = 2 returning id)
      insert into usuario_escuela select u.id, e.id, 'activo', '2027-01-05' from u, escuela e where e.codigo = 'club-vecino'`);
    const vecino = new Navegador(prueba.app);
    expect((await vecino.ingresar({ mail: 'vecino@escuela-demo.test', contrasena: 'demo1234' })).status).toBe(201);
    expect((await vecino.pedir('get', '/eventos')).body).toMatchObject({ total: 0 });
    expect((await vecino.pedir('get', '/pedidos-indumentaria')).body).toMatchObject({ total: 0 });
    const cambios = { ...CAMPAMENTO, precioAnterior: '15000' };
    for (const [metodo, ruta, cuerpo] of [
      ['get', '/eventos/1', undefined], ['put', '/eventos/1', cambios], ['get', '/eventos/1/inscripciones', undefined],
      ['post', '/eventos/1/inscripciones', { alumnoId: BRUNO }], ['post', '/eventos/1/inscripciones/1/anulacion', MOTIVO],
      ['get', '/pedidos-indumentaria/1', undefined], ['post', '/pedidos-indumentaria/1/anulacion', MOTIVO], ['post', '/pedidos-indumentaria', nuevoPedido()],
    ] as const) {
      expect((await vecino.pedir(metodo, ruta, cuerpo)).status, `${metodo} ${ruta}`).toBe(404);
    }
    // Tampoco puede anotar en un evento propio a un alumno ajeno.
    const propio = (await vecino.pedir('post', '/eventos', CAMPAMENTO)).body as Evento;
    expect((await anotar(propio.id, TOMAS, vecino)).status).toBe(404);
    expect((await participantes('1')).total).toBe(2);
  });

  it('en modo soporte se consulta pero no se modifica', async () => {
    const soporte = new Navegador(prueba.app);
    await soporte.ingresar(SUPERADMIN_DE_PRUEBA);
    await soporte.pedir('post', '/plataforma/escuelas/1/soporte');
    for (const ruta of ['/eventos', '/eventos/1', '/eventos/1/inscripciones', '/pedidos-indumentaria', '/pedidos-indumentaria/1']) {
      expect((await soporte.pedir('get', ruta)).status, ruta).toBe(200);
    }
    for (const [metodo, ruta, cuerpo] of [
      ['post', '/eventos', CAMPAMENTO], ['put', '/eventos/1', { ...CAMPAMENTO, precioAnterior: '15000' }], ['post', '/eventos/1/inscripciones', { alumnoId: BRUNO }],
      ['post', '/eventos/1/inscripciones/1/anulacion', MOTIVO], ['post', '/pedidos-indumentaria', nuevoPedido()], ['post', '/pedidos-indumentaria/1/anulacion', MOTIVO],
    ] as const) {
      expect((await soporte.pedir(metodo, ruta, cuerpo)).status, `${metodo} ${ruta}`).toBe(403);
    }
  });
});
