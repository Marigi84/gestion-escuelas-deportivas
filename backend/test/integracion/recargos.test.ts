import { randomUUID } from 'node:crypto';
import request, { type Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Cuota, ListadoDeCuotas } from '../../src/cuotas/cuotas.esquemas.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #71 (CU-24) y casos PR-CU24-01 a 08, 13 y 14, con los datos ficticios de la escuela 1. Abril de 2027 vence
// el 12: el primer recargo (10 %) corre desde el 13 y el segundo (15 %), desde el 20. Julia y Tomás son hermanos: 27.000.
const [TOMAS, JULIA, BRUNO, CAMILA, LUCAS, MIA] = ['1', '2', '3', '4', '5', '6'];
const CLAVE = 'clave-de-las-tareas-para-las-pruebas';
const RECARGOS = [{ porcentaje: 10, fechaAplicacion: null }, { porcentaje: 15, fechaAplicacion: '2027-04-20' }];
const MOTIVO = { motivo: 'Avisó que cobraba tarde' };

describe('recargos por mora (#71)', () => {
  let prueba: AplicacionDePrueba;
  let admin: Navegador;

  const enElMomento = (momento: string): void => {
    prueba.adelanto = new Date(momento).getTime() - Date.now();
  };
  const correr = (autorizacion = `Bearer ${CLAVE}`): Promise<Response> =>
    request(prueba.app.getHttpServer()).post('/api/v1/tareas/recargos').set('Authorization', autorizacion).then((r) => r);
  const correrEl = async (momento: string): Promise<unknown> => {
    enElMomento(momento.includes('T') ? momento : `${momento}T12:00:00-03:00`);
    return (await correr()).body as unknown;
  };
  /** El administrador entra a esa hora: su sesión dura menos que los saltos de fecha de estas pruebas. */
  const ingresar = async (): Promise<void> => {
    admin = new Navegador(prueba.app);
    expect((await admin.ingresar()).status).toBe(201);
  };
  const cuotaDe = async (alumno: string, periodo = '2027-04'): Promise<Cuota> => {
    await ingresar();
    const { datos } = (await admin.pedir('get', `/cuotas?periodo=${periodo}`)).body as ListadoDeCuotas;
    return (await admin.pedir('get', `/cuotas/${datos.find((c) => c.alumno.id === alumno && c.estado !== 'anulada')!.id}`)).body as Cuota;
  };
  /** Un pago ya imputado a esa cuota. Se registra por la base hasta que exista el cobro (Sprint 6). */
  const pagar = async (cuota: string, alumno: string, importe: number): Promise<void> => {
    await prueba.dueno.query(
      `with o as (insert into operacion values (gen_random_uuid(), 1, 1, $2, '2027-04-10', '2027-04-10 12:00-03', 2, 'De esta prueba', false, 'confirmada') returning id),
            p as (insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado) select 1, id, 1, $1, 'cuotas', $2, 'vigente' from o returning id)
       insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, cuota_id) select 1, id, now(), $2, 'vigente', $3 from p`,
      [alumno, importe, cuota],
    );
  };

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar({ claveDeTareas: CLAVE });
    // Febrero y marzo no generan recargos nuevos, para mirar solo abril.
    await prueba.dueno.query('delete from mes_recargo');
  });
  afterAll(() => prueba?.detener());
  beforeEach(async () => {
    await prueba.dueno.query(`
      create temp table if not exists nuevas (id bigint); truncate nuevas;
      insert into nuevas select c.id from cuota c join mes m on m.id = c.mes_id where m.mes >= 4;
      delete from imputacion where cuota_id in (select id from nuevas) or pago_id in (select p.id from pago p join operacion o on o.id = p.operacion_id where o.descripcion = 'De esta prueba');
      delete from pago where operacion_id in (select id from operacion where descripcion = 'De esta prueba');
      delete from operacion where descripcion = 'De esta prueba';
      delete from ajuste; delete from recargo where cuota_id in (select id from nuevas); delete from cuota where id in (select id from nuevas);
      delete from mes_anulacion; delete from mes_recargo; delete from mes where mes >= 4; delete from auditoria; delete from sesion;`);
    enElMomento('2027-04-05T12:00:00-03:00');
    await ingresar();
    const apertura = { monto: '30000.00', montoPropuesto: '30000.00', esMontoNuevo: false, fechaVencimiento: '2027-04-12', recargos: RECARGOS };
    expect((await admin.pedir('post', '/meses/2027-04/apertura', apertura)).status).toBe(201);
  });

  it('el día del vencimiento todavía no hay mora, y el siguiente se aplica una sola vez (PR-CU24-01, 03 a 05 y 13)', async () => {
    enElMomento('2027-04-10T12:00:00-03:00');
    await pagar((await cuotaDe(MIA)).id, MIA, 30000);
    await pagar((await cuotaDe(BRUNO)).id, BRUNO, 8000);
    // Las 23:59:59 del 12 en Argentina ya son el 13 en UTC.
    for (const momento of ['2027-04-11', '2027-04-12T00:00:00-03:00', '2027-04-12T23:59:59-03:00']) expect(await correrEl(momento)).toEqual({ aplicados: 0, fallidas: 0 });

    expect(await correrEl('2027-04-13T00:00:00-03:00')).toEqual({ aplicados: 4, fallidas: 0 });
    expect(await cuotaDe(CAMILA)).toMatchObject({
      estado: 'vencida', importe: '30000.00', recargo: '3000.00', saldo: '33000.00',
      recargos: [{ porcentaje: 10, importe: '3000.00', fechaAplicacion: '2027-04-13', estado: 'vigente', cierre: null }],
    });
    // Con el descuento de hermanos ya aplicado, y solo sobre lo que falta pagar.
    expect(await cuotaDe(JULIA)).toMatchObject({ recargo: '2700.00', saldo: '29700.00' });
    expect(await cuotaDe(BRUNO)).toMatchObject({ pagado: '8000.00', recargo: '2200.00', saldo: '24200.00' });
    expect(await cuotaDe(MIA)).toMatchObject({ estado: 'pagada', recargos: [] });

    expect(await correrEl('2027-04-13')).toEqual({ aplicados: 0, fallidas: 0 });
    expect(await correrEl('2027-04-14')).toEqual({ aplicados: 0, fallidas: 0 });
    const { rows } = await prueba.dueno.query("select usuario_id, escuela_id, entidad, detalle from auditoria where accion = 'aplicar_recargos'");
    expect(rows).toEqual([
      { usuario_id: null, escuela_id: '1', entidad: 'mes', detalle: { periodo: '2027-04', escalon: 1, porcentaje: 10, fechaAplicacion: '2027-04-13', recargos: 4, total: '10600.00' } },
    ]);
  });

  it('el segundo se aplica desde su fecha, sobre el saldo de la cuota sin contar el primero (PR-CU24-07 y 14)', async () => {
    await correrEl('2027-04-13');
    expect(await correrEl('2027-04-19T23:59:59-03:00')).toEqual({ aplicados: 0, fallidas: 0 });
    expect(await correrEl('2027-04-20T00:00:00-03:00')).toEqual({ aplicados: 5, fallidas: 0 });
    expect(await cuotaDe(CAMILA)).toMatchObject({ recargo: '7500.00', saldo: '37500.00', recargos: [{ importe: '3000.00' }, { importe: '4500.00', fechaAplicacion: '2027-04-20' }] });
    expect(await correrEl('2027-05-02')).toEqual({ aplicados: 0, fallidas: 0 });
  });

  it('si un día no corrió, al siguiente se pone al día con las fechas que correspondían', async () => {
    expect(await correrEl('2027-04-21')).toEqual({ aplicados: 10, fallidas: 0 });
    expect((await cuotaDe(CAMILA)).recargos.map(({ importe, fechaAplicacion }) => [importe, fechaAplicacion])).toEqual([['3000.00', '2027-04-13'], ['4500.00', '2027-04-20']]);
  });

  it.each(['condonacion', 'anulacion'])('uno con %s no se vuelve a aplicar, y el otro sí (PR-CU24-06 y 08)', async (accion) => {
    await correrEl('2027-04-13');
    const { recargos } = await cuotaDe(CAMILA);
    expect((await admin.pedir('post', `/recargos/${recargos[0]!.id}/${accion}`, MOTIVO)).status).toBe(200);
    expect(await correrEl('2027-04-14')).toEqual({ aplicados: 0, fallidas: 0 });
    expect(await correrEl('2027-04-20')).toEqual({ aplicados: 5, fallidas: 0 });
    expect(await cuotaDe(CAMILA)).toMatchObject({ recargo: '4500.00', saldo: '34500.00' });
  });

  it('uno condonado del segundo escalón tampoco vuelve, y el primero sigue (PR-CU24-08)', async () => {
    await correrEl('2027-04-20');
    const { recargos } = await cuotaDe(CAMILA);
    expect((await admin.pedir('post', `/recargos/${recargos[1]!.id}/condonacion`, MOTIVO)).status).toBe(200);
    expect(await correrEl('2027-04-21')).toEqual({ aplicados: 0, fallidas: 0 });
    expect(await cuotaDe(CAMILA)).toMatchObject({ recargo: '3000.00', saldo: '33000.00' });
  });

  it('el primero en un día fijo se aplica desde ese día, y no al vencer (PR-CU24-02)', async () => {
    await prueba.dueno.query("delete from mes_recargo where escalon = 2; update mes_recargo set fecha_aplicacion = '2027-04-15'");
    expect(await correrEl('2027-04-14')).toEqual({ aplicados: 0, fallidas: 0 });
    expect(await correrEl('2027-04-15')).toEqual({ aplicados: 5, fallidas: 0 });
  });

  it('quien ya pagó no recibe recargo, aunque su pago todavía figure como saldo a favor', async () => {
    enElMomento('2027-04-08T12:00:00-03:00');
    await ingresar();
    // Debe también febrero y marzo: alcanza para los tres meses. Bruno paga solo una parte.
    for (const [alumnoId, importe] of [[4, '90000.00'], [3, '37000.00']] as const) {
      const pago = { operacionId: randomUUID(), formaPagoId: 1, importe, fechaPago: '2027-04-08', sinConexion: false, partes: [{ alumnoId, concepto: 'cuotas', importe }] };
      const respuesta = await admin.pedir('post', '/pagos', pago);
      expect(respuesta.status, JSON.stringify(respuesta.body)).toBe(201);
    }
    try {
      expect(await correrEl('2027-04-13')).toEqual({ aplicados: 4, fallidas: 0 });
      expect(await cuotaDe(CAMILA)).toMatchObject({ estado: 'pagada', recargos: [] });
      // 27.000 de marzo y 10.000 de abril: el recargo es sobre los 20.000 que faltan.
      expect(await cuotaDe(BRUNO)).toMatchObject({ pagado: '10000.00', recargo: '2000.00' });
    } finally {
      await prueba.dueno.query(`
        create temp table de_la_app as select id from operacion where fecha_pago = '2027-04-08';
        delete from recibo where pago_id in (select id from pago where operacion_id in (select id from de_la_app));
        delete from imputacion where pago_id in (select id from pago where operacion_id in (select id from de_la_app));
        delete from pago where operacion_id in (select id from de_la_app); delete from operacion where id in (select id from de_la_app);`);
    }
  });

  it('una cuota al día a la que después se le aumenta el importe no recibe recargos viejos', async () => {
    const { id } = await cuotaDe(CAMILA);
    await pagar(id, CAMILA, 30000);
    await correrEl('2027-04-20');
    enElMomento('2027-04-25T12:00:00-03:00');
    await ingresar();
    expect((await admin.pedir('post', `/cuotas/${id}/ajustes`, { importeAnterior: '30000', importeNuevo: '40000', motivo: 'Faltaba una parte' })).status).toBe(201);
    expect(await correrEl('2027-04-26')).toEqual({ aplicados: 0, fallidas: 0 });
    expect(await cuotaDe(CAMILA)).toMatchObject({ saldo: '10000.00', recargos: [] });
  });

  it('al anular la apertura se anulan los recargos aplicados, y al abrir de nuevo rigen las condiciones nuevas (RN-61)', async () => {
    await correrEl('2027-04-13');
    const anterior = await cuotaDe(CAMILA);
    expect((await admin.pedir('post', '/meses/2027-04/apertura/anulacion', MOTIVO)).status).toBe(200);
    expect((await admin.pedir('get', `/cuotas/${anterior.id}`)).body).toMatchObject({ estado: 'anulada', recargos: [{ estado: 'anulado' }] });
    const apertura = { monto: '30000.00', montoPropuesto: '30000.00', esMontoNuevo: false, fechaVencimiento: '2027-04-20', recargos: [{ porcentaje: 5, fechaAplicacion: null }] };
    expect((await admin.pedir('post', '/meses/2027-04/apertura', apertura)).status).toBe(201);
    expect(await correrEl('2027-04-20')).toEqual({ aplicados: 0, fallidas: 0 });
    expect(await correrEl('2027-04-21')).toEqual({ aplicados: 5, fallidas: 0 });
    expect(await cuotaDe(CAMILA)).toMatchObject({ recargo: '1500.00' });
  });

  it('una cuota anulada, ajustada a cero o de un mes anulado no recibe recargo; una ajustada, sobre el importe nuevo y al peso', async () => {
    const ajustar = async (alumno: string, importeNuevo: string): Promise<void> => {
      const { id, importe } = await cuotaDe(alumno);
      expect((await admin.pedir('post', `/cuotas/${id}/ajustes`, { importeAnterior: importe, importeNuevo, motivo: 'Vino medio mes' })).status).toBe(201);
    };
    await ajustar(TOMAS, '0');
    await ajustar(JULIA, '12345.50');
    // El 10 % es menos de un peso y se redondea a cero: no hay recargo.
    await ajustar(BRUNO, '4');
    await admin.pedir('post', `/cuotas/${(await cuotaDe(MIA)).id}/anulacion`, MOTIVO);
    expect(await correrEl('2027-04-13')).toEqual({ aplicados: 2, fallidas: 0 });
    expect(await cuotaDe(JULIA)).toMatchObject({ recargo: '1235.00' });
    await ingresar();
    expect((await admin.pedir('post', '/meses/2027-04/apertura/anulacion', MOTIVO)).status).toBe(200);
    expect(await correrEl('2027-04-20')).toEqual({ aplicados: 0, fallidas: 0 });
  });

  it('una cuota agregada después del vencimiento solo recibe los recargos que vienen después', async () => {
    const [anulada] = [await cuotaDe(MIA)];
    await admin.pedir('post', `/cuotas/${anulada.id}/anulacion`, MOTIVO);
    await correrEl('2027-04-13');
    await ingresar();
    expect((await admin.pedir('post', '/cuotas', { periodo: '2027-04', alumnoId: MIA, importe: '15000' })).status).toBe(201);
    expect(await correrEl('2027-04-14')).toEqual({ aplicados: 0, fallidas: 0 });
    await correrEl('2027-04-20');
    expect(await cuotaDe(MIA)).toMatchObject({ recargo: '2250.00', recargos: [{ porcentaje: 15 }] });
  });

  it('dos corridas a la vez, o una mientras se corrigen cuotas, no duplican recargos ni dejan uno mal calculado', async () => {
    enElMomento('2027-04-13T12:00:00-03:00');
    const { id } = await cuotaDe(CAMILA);
    // Mientras otra transacción corrige la cuota de Camila, las dos corridas esperan y después calculan con el importe nuevo.
    await prueba.dueno.query(`begin; select 1 from alumno where id = ${CAMILA} for update;
      insert into ajuste (escuela_id, cuota_id, realizado_en, realizado_por, importe_anterior, importe_nuevo, motivo) values (1, ${id}, '2027-04-13 09:00-03', 2, 30000, 10000, 'Vino medio mes')`);
    const corridas = Promise.all([correr(), correr()]);
    await new Promise((listo) => setTimeout(listo, 500));
    await prueba.dueno.query('commit');
    const [una, otra] = (await corridas).map(({ body }) => body as { aplicados: number; fallidas: number });
    expect([una!.fallidas, otra!.fallidas, una!.aplicados + otra!.aplicados]).toEqual([0, 0, 5]);
    expect((await cuotaDe(CAMILA)).recargos).toMatchObject([{ importe: '1000.00' }]);
  });

  it('un alumno dado de baja sigue debiendo, y su cuota también recibe el recargo (RN-32)', async () => {
    await prueba.dueno.query("insert into mes_recargo (mes_id, escalon, escuela_id, porcentaje, fecha_aplicacion) values (2, 1, 1, 10, '2027-02-11')");
    // En febrero deben Lucas, dado de baja, Camila y Mía. Bruno ya tuvo ese recargo.
    expect(await correrEl('2027-04-06')).toEqual({ aplicados: 3, fallidas: 0 });
    expect(await cuotaDe(LUCAS, '2027-02')).toMatchObject({ recargo: '3000.00', saldo: '33000.00' });
    await prueba.dueno.query('delete from recargo where cuota_id in (select id from cuota where mes_id = 2) and cerrado_por is null and id not in (select recargo_id from imputacion where recargo_id is not null)');
  });

  describe('varias escuelas', () => {
    beforeEach(async () => {
      await prueba.dueno.query(`
        delete from recargo where escuela_id > 1; delete from cuota where escuela_id > 1; delete from mes_recargo where escuela_id > 1; delete from mes where escuela_id > 1;
        delete from alumno where escuela_id > 1; delete from escuela where id > 1;
        insert into escuela (id, nombre, codigo, estado, fecha_alta, fecha_baja) overriding system value values (7, 'Vecina', 'vecina', 'activa', '2027-01-05', null), (8, 'Cerrada', 'cerrada', 'baja', '2027-01-05', '2027-04-06');
        insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio) select id, '5099999' || id, 'Pablo', 'Vecino', '2015-05-05', 'Calle 1' from escuela where id > 1;
        insert into mes (escuela_id, anio, mes, estado, monto, fecha_vencimiento, abierto_por, abierto_en) select id, 2027, 3, 'abierto', 20000, '2027-04-12', 2, '2027-03-05 12:00-03' from escuela where id > 1;
        insert into mes_recargo (mes_id, escalon, escuela_id, porcentaje, fecha_aplicacion) select id, 1, escuela_id, 5, '2027-04-13' from mes where escuela_id > 1;
        insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado)
          select m.escuela_id, m.id, a.id, m.abierto_en, 20000, 0, 'vigente' from mes m join alumno a on a.escuela_id = m.escuela_id where m.escuela_id > 1;`);
    });
    const deLasOtras = async (): Promise<unknown[]> => (await prueba.dueno.query<{ escuela_id: string; importe: string }>('select escuela_id, importe from recargo where escuela_id > 1 order by 1')).rows;

    it('cada una con sus condiciones, y no a las dadas de baja', async () => {
      expect(await correrEl('2027-04-13')).toEqual({ aplicados: 6, fallidas: 0 });
      expect(await deLasOtras()).toEqual([{ escuela_id: '7', importe: '1000.00' }]);
    });

    it('si una falla, las demás siguen y esa se reintenta al día siguiente', async () => {
      await prueba.dueno.query('alter table recargo add constraint falla_de_prueba check (escuela_id <> 1 or porcentaje <> 10 or fecha_aplicacion < \'2027-04-01\')');
      try {
        expect(await correrEl('2027-04-13')).toEqual({ aplicados: 1, fallidas: 1 });
      } finally {
        await prueba.dueno.query('alter table recargo drop constraint falla_de_prueba');
      }
      expect(await correrEl('2027-04-14')).toEqual({ aplicados: 5, fallidas: 0 });
    });
  });

  it('sin la clave se rechaza, también con una sesión de superadministrador', async () => {
    enElMomento('2027-04-13T12:00:00-03:00');
    expect((await correr('Bearer otra-clave')).status).toBe(401);
    const plataforma = new Navegador(prueba.app);
    await plataforma.ingresar(SUPERADMIN_DE_PRUEBA);
    expect((await plataforma.pedir('post', '/tareas/recargos')).status).toBe(401);
  });

  it('con 2.000 alumnos y tres años de historia termina bien dentro del tiempo del servidor', async () => {
    await prueba.dueno.query(`
      insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio) select 1, (60000000 + n)::text, 'Nombre ' || n, 'Apellido ' || n, '2015-05-05', 'Calle 1' from generate_series(1, 2000) n;
      insert into mes (escuela_id, anio, mes, estado, monto, fecha_vencimiento, abierto_por, abierto_en)
        select 1, 2023 + (n / 12), 1 + n % 12, 'abierto', 30000, make_date(2023 + (n / 12), 1 + n % 12, 10), 2, make_date(2023 + (n / 12), 1 + n % 12, 1) from generate_series(1, 36) n;
      insert into mes_recargo (mes_id, escalon, escuela_id, porcentaje, fecha_aplicacion) select id, 1, 1, 10, fecha_vencimiento + 1 from mes where anio < 2027;
      insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado)
        select 1, m.id, a.id, m.abierto_en, 30000, 0, 'vigente' from mes m, alumno a where a.escuela_id = 1 and a.dni like '6000%' and m.escuela_id = 1 and (m.anio < 2027 or m.mes = 4);
      analyze;`);
    const { rows } = await prueba.dueno.query<{ n: number }>("select count(*)::int as n from cuota c join mes_recargo r on r.mes_id = c.mes_id where c.escuela_id = 1 and r.fecha_aplicacion <= '2027-04-13'");
    const delMes = (await prueba.dueno.query('select 1 from cuota c join mes m on m.id = c.mes_id where c.escuela_id = 1 and m.anio = 2027 and m.mes = 4')).rowCount;
    for (const [caso, dia, esperados] of [['la puesta al día de tres años', '2027-04-13', rows[0]!.n], ['un día sin nada nuevo', '2027-04-14', 0], ['el segundo recargo de un mes', '2027-04-20', delMes]] as const) {
      const comienzo = performance.now();
      const cuerpo = await correrEl(dia);
      const milisegundos = Math.round(performance.now() - comienzo);
      console.info(`Recargos, ${caso}: ${milisegundos} ms`);
      expect(cuerpo).toEqual({ aplicados: esperados, fallidas: 0 });
      expect(milisegundos).toBeLessThan(20_000);
    }
  }, 90_000);
});
