import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AlumnosSinCuota, Cuota, ListadoDeCuotas, Mes } from '../../src/cuotas/cuotas.esquemas.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #68, #69 y #70 (CU-10 a CU-12) y casos PR-CU10-06 a 08, con los datos ficticios de la escuela 1. Cada
// prueba empieza el 5 de abril de 2027 con abril recién abierto. Camila y Mía deben febrero y marzo; Bruno, 27.000 de marzo.
const [TOMAS, JULIA, BRUNO, CAMILA, LUCAS, MIA] = ['1', '2', '3', '4', '5', '6'];
const APERTURA = { monto: '30000.00', montoPropuesto: '30000.00', esMontoNuevo: false, fechaVencimiento: '2027-04-12', recargos: [{ porcentaje: 10, fechaAplicacion: null }] };
const MOTIVO = { motivo: 'Me equivoqué' };

describe('corregir cuotas y recargos (#68, #69, #70)', () => {
  let prueba: AplicacionDePrueba;
  let admin: Navegador;

  const enLaFecha = (fecha: string): void => {
    prueba.adelanto = new Date(`${fecha}T12:00:00-03:00`).getTime() - Date.now();
  };
  const ingresar = async (): Promise<Navegador> => {
    const navegador = new Navegador(prueba.app);
    expect((await navegador.ingresar()).status).toBe(201);
    return navegador;
  };
  const limpiar = (): Promise<unknown> =>
    prueba.dueno.query(`
      create temp table if not exists nuevas (id bigint); truncate nuevas;
      insert into nuevas select c.id from cuota c join mes m on m.id = c.mes_id where m.mes >= 4;
      delete from imputacion where cuota_id in (select id from nuevas) or recargo_id in (select id from recargo where cuota_id in (select id from nuevas))
        or pago_id in (select p.id from pago p join operacion o on o.id = p.operacion_id where o.descripcion = 'De esta prueba');
      delete from pago where operacion_id in (select id from operacion where descripcion = 'De esta prueba');
      delete from operacion where descripcion = 'De esta prueba';
      delete from ajuste; delete from recargo where cuota_id in (select id from nuevas); delete from cuota where id in (select id from nuevas);
      delete from mes_anulacion; delete from mes_recargo where mes_id in (select id from mes where mes >= 4); delete from mes where mes >= 4;`);
  /** Un pago de cuotas registrado ese día. Hasta el Sprint 6 no cancela nada solo: queda como saldo a favor. */
  const pagar = async (alumno: string, importe: number, registrado: string): Promise<void> => {
    await prueba.dueno.query(
      `with o as (insert into operacion values (gen_random_uuid(), 1, 1, $2, $3::date, ($3 || ' 12:00-03')::timestamptz, 2, 'De esta prueba', false, 'confirmada') returning id)
       insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado) select 1, id, 1, $1, 'cuotas', $2, 'vigente' from o`,
      [alumno, importe, registrado],
    );
  };
  const imputar = async (alumno: string, tabla: 'cuota' | 'recargo', deuda: string, importe: number): Promise<void> => {
    await prueba.dueno.query(
      `insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, ${tabla}_id)
       select 1, max(p.id), now(), $2, 'vigente', $3 from pago p join operacion o on o.id = p.operacion_id where p.alumno_id = $1 and o.descripcion = 'De esta prueba'`,
      [alumno, importe, deuda],
    );
  };
  const recargar = async (cuota: string, importe: number, escalon = 1): Promise<string> => {
    const { rows } = await prueba.dueno.query<{ id: string }>(
      "insert into recargo (escuela_id, cuota_id, escalon, porcentaje, importe, fecha_aplicacion, estado) values (1, $1, $2, 10, $3, '2027-04-13', 'vigente') returning id",
      [cuota, escalon, importe],
    );
    return rows[0]!.id;
  };

  const abrir = (): Promise<Response> => admin.pedir('post', '/meses/2027-04/apertura', APERTURA);
  const listar = async (filtros = 'periodo=2027-04'): Promise<ListadoDeCuotas> => (await admin.pedir('get', `/cuotas?${filtros}`)).body as ListadoDeCuotas;
  const cuotaDe = async (alumno: string, periodo = '2027-04'): Promise<ListadoDeCuotas['datos'][number]> =>
    (await listar(`periodo=${periodo}`)).datos.find((c) => c.alumno.id === alumno && c.estado !== 'anulada')!;
  const consultar = async (id: string): Promise<Cuota> => (await admin.pedir('get', `/cuotas/${id}`)).body as Cuota;
  const ajustar = (id: string, importeAnterior: string, importeNuevo: string): Promise<Response> =>
    admin.pedir('post', `/cuotas/${id}/ajustes`, { importeAnterior, importeNuevo, motivo: 'Vino medio mes' });
  const aFavor = async (alumno: string): Promise<number> => {
    const { rows } = await prueba.dueno.query<{ total: string }>('select coalesce(sum(saldo), 0) as total from v_saldo_a_favor where alumno_id = $1', [alumno]);
    return Number(rows[0]!.total);
  };
  const error = (respuesta: Response): [number, string] => [respuesta.status, (respuesta.body as { detail: string }).detail];

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar();
  });
  afterAll(() => prueba?.detener());
  beforeEach(async () => {
    await limpiar();
    await prueba.dueno.query('delete from sesion');
    enLaFecha('2027-04-05');
    admin = await ingresar();
    expect((await abrir()).status).toBe(201);
  });

  describe('anular la apertura (RN-61)', () => {
    const anular = (periodo = '2027-04', quien = admin): Promise<Response> => quien.pedir('post', `/meses/${periodo}/apertura/anulacion`, MOTIVO);

    it('anula las cuotas y sus recargos, vuelven los saldos a favor y se puede abrir de nuevo (PR-CU10-06)', async () => {
      await anular();
      // Debe 27.000 de marzo: 5.000 alcanzan para abril.
      await pagar(TOMAS, 32000, '2027-03-20');
      await abrir();
      const cuota = await cuotaDe(TOMAS);
      expect(cuota).toMatchObject({ importe: '27000.00', pagado: '5000.00', saldo: '22000.00' });
      await recargar(cuota.id, 2200);

      const respuesta = await anular();
      expect(respuesta.status).toBe(200);
      const mes = respuesta.body as Mes;
      expect(mes).toMatchObject({ estado: 'anulado', puedeAbrirse: true, resumen: { cuotas: 5, conSaldoAFavor: 1 } });
      expect(mes.anulaciones).toEqual([expect.objectContaining({ por: 'admin@escuela-demo.test', motivo: 'Me equivoqué' }), expect.anything()]);
      expect(await aFavor(TOMAS)).toBe(5000);
      expect(await consultar(cuota.id)).toMatchObject({
        estado: 'anulada', importe: '27000.00', pagado: '0.00', saldo: '0.00', anulacion: { por: 'admin@escuela-demo.test', motivo: 'Me equivoqué' }, recargos: [{ estado: 'anulado' }],
      });

      expect((await abrir()).status).toBe(201);
      expect(await cuotaDe(TOMAS)).toMatchObject({ pagado: '5000.00', saldo: '22000.00', recargo: '0.00' });
      expect((await listar('periodo=2027-04&estado=anulada')).total).toBe(10);
    });

    it('con un pago registrado después de abrir no se puede, y no cambia nada (PR-CU10-07)', async () => {
      const cuota = await cuotaDe(BRUNO);
      await pagar(BRUNO, 1000, '2027-04-06');
      // Un saldo a favor sin usar no molesta: solo cuenta lo que cancela una cuota del mes.
      await imputar(BRUNO, 'recargo', await recargar(cuota.id, 3000), 1000);
      const respuesta = await anular();
      expect(error(respuesta)).toEqual([422, 'No se puede anular la apertura: una cuota ya tiene pagos registrados. Corregí las cuotas que estén mal de a una.']);
      expect((respuesta.body as { codigo: string }).codigo).toBe('RN-61');
      expect((await listar('periodo=2027-04&estado=anulada')).total).toBe(0);
    });

    it('exige el motivo, y un mes que no está abierto no tiene qué anular', async () => {
      expect((await admin.pedir('post', '/meses/2027-04/apertura/anulacion', { motivo: ' ' })).status).toBe(400);
      expect((await anular('2027-05')).status).toBe(409);
      expect((await anular('2027-01')).status).toBe(409);
      const respuestas = await Promise.all([anular(), anular('2027-04', await ingresar())]);
      expect(respuestas.map(({ status }) => status).sort()).toEqual([200, 409]);
    });
  });

  describe('mes sin cobro (RN-04)', () => {
    const marcar = (periodo: string): Promise<Response> => admin.pedir('post', `/meses/${periodo}/sin-cobro`);
    const quitar = (periodo: string): Promise<Response> => admin.pedir('delete', `/meses/${periodo}/sin-cobro`);

    it('se marca por adelantado, no genera cuotas y se puede deshacer (PR-CU10-08)', async () => {
      expect((await marcar('2028-01')).body).toMatchObject({ estado: 'sin_cobro', puedeAbrirse: false, resumen: { cuotas: 0 } });
      expect(error(await marcar('2028-01'))).toEqual([409, 'El mes ya está marcado como sin cobro.']);
      expect((await quitar('2028-01')).body).toMatchObject({ estado: 'sin_abrir', puedeAbrirse: false });
      expect((await quitar('2028-01')).status).toBe(409);
      const { rows } = await prueba.dueno.query<{ id: string }>('select id from mes where anio = 2028');
      expect((await prueba.acciones('mes', rows[0]!.id)).map(({ accion }) => accion)).toEqual(['marcar_sin_cobro', 'quitar_sin_cobro']);
    });

    it('uno abierto no se puede marcar; uno anulado sí, y al deshacerlo se puede abrir', async () => {
      expect(error(await marcar('2027-04'))).toEqual([409, 'El mes está abierto y tiene cuotas. Primero hay que anular la apertura.']);
      await admin.pedir('post', '/meses/2027-04/apertura/anulacion', MOTIVO);
      expect((await marcar('2027-04')).body).toMatchObject({ estado: 'sin_cobro' });
      // Sus cuotas anuladas se siguen viendo, con el vencimiento que tenían.
      const { total, datos } = await listar();
      expect([total, datos[0]?.fechaVencimiento]).toEqual([5, '2027-04-12']);
      expect(await consultar(datos[0]!.id)).toMatchObject({ estado: 'anulada', fechaVencimiento: '2027-04-12' });
      expect((await abrir()).status).toBe(409);
      expect((await quitar('2027-04')).body).toMatchObject({ estado: 'anulado', puedeAbrirse: true, monto: '30000.00' });
      expect((await abrir()).status).toBe(201);
    });
  });

  describe('listado y detalle (CU-12)', () => {
    it('filtra por alumno, mes y estado', async () => {
      const abril = await listar();
      expect(abril.total).toBe(5);
      expect(abril.datos.map(({ alumno }) => alumno.apellido)).toEqual([...abril.datos.map(({ alumno }) => alumno.apellido)].sort());
      const { alumno } = await cuotaDe(CAMILA);
      const deCamila = await listar(`texto=${encodeURIComponent(alumno.apellido.toUpperCase())}`);
      expect(deCamila.datos.filter((c) => c.alumno.id === CAMILA).map(({ periodo, estado }) => [periodo, estado])).toEqual([['2027-04', 'por_vencer'], ['2027-03', 'vencida'], ['2027-02', 'vencida']]);
      const pagadas = await listar('estado=pagada');
      expect(pagadas.datos.every(({ saldo }) => saldo === '0.00')).toBe(true);
      expect(pagadas.datos.filter((c) => c.periodo === '2027-02').map((c) => c.alumno.id).sort()).toEqual([TOMAS, JULIA, BRUNO]);
      expect((await listar('periodo=2027-04&estado=vencida')).total).toBe(0);
      // Vence el 12: el 12 todavía no está vencida; el 13, sí.
      enLaFecha('2027-04-12');
      admin = await ingresar();
      expect((await listar('periodo=2027-04&estado=vencida')).total).toBe(0);
      enLaFecha('2027-04-13');
      admin = await ingresar();
      expect((await listar('periodo=2027-04&estado=vencida')).total).toBe(5);
      expect((await listar('periodo=2027-04&tamano=2&pagina=2')).datos).toHaveLength(1);
      expect((await admin.pedir('get', '/cuotas?periodo=2027-13')).status).toBe(400);
    });

    it('el detalle muestra los recargos y los pagos', async () => {
      const cuota = await consultar((await cuotaDe(BRUNO, '2027-02')).id);
      expect(cuota).toMatchObject({
        periodo: '2027-02', estado: 'pagada', monto: '30000.00', descuento: 0, importe: '30000.00', recargo: '3000.00', pagado: '33000.00', saldo: '0.00',
        generadaEn: '2027-02-01T12:00:00.000Z', anulacion: null, ajustes: [],
        recargos: [{ porcentaje: 10, importe: '3000.00', pagado: '3000.00', fechaAplicacion: '2027-02-11', estado: 'vigente', cierre: null }],
      });
      expect(cuota.pagos.map(({ fecha, importe, deRecargo }) => [fecha, importe, deRecargo])).toEqual([['2027-02-15', '30000.00', false], ['2027-02-15', '3000.00', true]]);
      expect((await admin.pedir('get', '/cuotas/999999')).status).toBe(404);
      expect((await admin.pedir('get', '/cuotas/abc')).status).toBe(404);
    });
  });

  describe('ajustar y anular una cuota (RN-33)', () => {
    it('quedan el importe anterior, el nuevo, el motivo, quién y cuándo', async () => {
      const { id } = await cuotaDe(TOMAS);
      expect((await ajustar(id, '27000', '13500.50')).status).toBe(201);
      const respuesta = await ajustar(id, '13500.50', '0');
      expect(respuesta.body).toMatchObject({ estado: 'pagada', importe: '0.00', saldo: '0.00', monto: '30000.00' });
      const { ajustes } = respuesta.body as Cuota;
      expect(ajustes).toMatchObject([
        { importeAnterior: '27000.00', importeNuevo: '13500.50', motivo: 'Vino medio mes', por: 'admin@escuela-demo.test' },
        { importeAnterior: '13500.50', importeNuevo: '0.00' },
      ]);
      expect(ajustes[0]!.en).toMatch(/^2027-04-05T15:/);
      expect((await prueba.acciones('cuota', id)).map(({ accion }) => accion)).toEqual(['ajustar_cuota', 'ajustar_cuota']);
    });

    it('rechaza el mismo importe, uno negativo, uno que quedó viejo y una cuota anulada', async () => {
      const { id } = await cuotaDe(TOMAS);
      expect((await ajustar(id, '27000', '27000.00')).status).toBe(422);
      expect((await ajustar(id, '27000', '-1')).status).toBe(400);
      expect(error(await ajustar(id, '30000', '10000'))).toEqual([409, 'El importe de la cuota cambió mientras tanto. Revisala de nuevo.']);
      const dos = await Promise.all([ajustar(id, '27000', '10000'), ajustar(id, '27000', '20000')]);
      expect(dos.map(({ status }) => status).sort()).toEqual([201, 409]);
      await admin.pedir('post', `/cuotas/${id}/anulacion`, MOTIVO);
      expect(error(await ajustar(id, '10000', '5000'))).toEqual([409, 'La cuota ya está anulada.']);
      expect((await admin.pedir('post', `/cuotas/${id}/anulacion`, MOTIVO)).status).toBe(409);
    });

    it('si ya se había pagado más, solo la diferencia cancela otras deudas, y lo que sobra queda a favor (PR-CU12-03)', async () => {
      const abril = await cuotaDe(TOMAS);
      const marzo = await cuotaDe(TOMAS, '2027-03');
      expect([marzo.saldo, abril.saldo]).toEqual(['27000.00', '27000.00']);
      // Dos pagos: el segundo es el que se recorta.
      for (const importe of [8000, 19000]) {
        await pagar(TOMAS, importe, '2027-04-06');
        await imputar(TOMAS, 'cuota', abril.id, importe);
      }
      const { body } = (await ajustar(abril.id, '27000', '10000')) as { status: number; body: Cuota };
      expect(body).toMatchObject({ estado: 'pagada', importe: '10000.00', pagado: '10000.00', saldo: '0.00' });
      expect(body.pagos.map(({ importe }) => importe)).toEqual(['8000.00', '2000.00']);
      expect(await cuotaDe(TOMAS, '2027-03')).toMatchObject({ pagado: '17000.00', saldo: '10000.00' });
      expect(await aFavor(TOMAS)).toBe(0);
      // Ya no queda deuda más vieja: el resto es saldo a favor.
      await pagar(TOMAS, 10000, '2027-04-06');
      await imputar(TOMAS, 'cuota', marzo.id, 10000);
      expect((await ajustar(abril.id, '10000', '4000.50')).body).toMatchObject({ estado: 'pagada', pagado: '4000.50' });
      expect(await aFavor(TOMAS)).toBe(5999.5);
      const { rows } = await prueba.dueno.query("select pago_id from imputacion i where estado = 'vigente' group by pago_id having sum(importe) > (select importe from pago where id = i.pago_id)");
      expect(rows).toEqual([]);
    });

    it('un aumento usa el saldo a favor que tenga', async () => {
      const cuota = await cuotaDe(CAMILA);
      await pagar(CAMILA, 95000, '2027-04-06');
      const { body } = (await ajustar(cuota.id, '30000', '40000')) as { status: number; body: Cuota };
      expect(body).toMatchObject({ importe: '40000.00', pagado: '35000.00', saldo: '5000.00' });
      expect(await aFavor(CAMILA)).toBe(0);
    });

    it('al anular la cuota se anulan sus recargos, y lo pagado cancela otras deudas', async () => {
      const cuota = await cuotaDe(MIA);
      await pagar(MIA, 33000, '2027-04-14');
      await imputar(MIA, 'cuota', cuota.id, 30000);
      await imputar(MIA, 'recargo', await recargar(cuota.id, 3000), 3000);
      const { body } = (await admin.pedir('post', `/cuotas/${cuota.id}/anulacion`, MOTIVO)) as { status: number; body: Cuota };
      expect(body).toMatchObject({ estado: 'anulada', saldo: '0.00', pagos: [], recargos: [{ estado: 'anulado', pagado: '0.00' }] });
      expect(await cuotaDe(MIA, '2027-02')).toMatchObject({ estado: 'pagada' });
      expect(await cuotaDe(MIA, '2027-03')).toMatchObject({ pagado: '3000.00' });
      expect(await aFavor(MIA)).toBe(0);
    });
  });

  describe('agregar la cuota de quien entró con el mes abierto (RN-30)', () => {
    const sinCuota = async (periodo = '2027-04'): Promise<AlumnosSinCuota['alumnos']> => ((await admin.pedir('get', `/meses/${periodo}/alumnos-sin-cuota`)).body as AlumnosSinCuota).alumnos;
    const agregar = (alumnoId: string, importe = '12000', periodo = '2027-04'): Promise<Response> => admin.pedir('post', '/cuotas', { periodo, alumnoId, importe });

    it('avisa quién falta, y al agregarla queda una sola', async () => {
      expect(await sinCuota()).toEqual([]);
      expect((await admin.pedir('post', `/alumnos/${LUCAS}/reactivacion`)).status).toBe(200);
      try {
        expect(await sinCuota()).toMatchObject([{ id: LUCAS, importeSugerido: '30000.00', anulada: false }]);
        const dos = await Promise.all([agregar(LUCAS), agregar(LUCAS)]);
        expect(dos.map(({ status }) => status).sort()).toEqual([201, 409]);
        expect(dos.find(({ status }) => status === 201)?.body).toMatchObject({ importe: '12000.00', saldo: '12000.00', estado: 'por_vencer', periodo: '2027-04', fechaVencimiento: '2027-04-12' });
        expect(await sinCuota()).toEqual([]);
        expect((await listar()).total).toBe(6);
      } finally {
        await prueba.dueno.query("delete from permanencia where alumno_id = 5 and fecha_baja is null");
      }
    });

    it('a quien entró después de ese mes no le falta la cuota', async () => {
      expect((await admin.pedir('post', `/alumnos/${LUCAS}/reactivacion`)).status).toBe(200);
      try {
        await prueba.dueno.query("update permanencia set fecha_alta = '2027-05-03' where alumno_id = 5 and fecha_baja is null");
        expect(await sinCuota()).toEqual([]);
        expect(error(await agregar(LUCAS))).toEqual([422, 'El alumno no estaba activo en ese mes.']);
      } finally {
        await prueba.dueno.query('delete from permanencia where alumno_id = 5 and fecha_baja is null');
      }
    });

    it('sugiere el importe con el descuento, y dice si la cuota se anuló a mano', async () => {
      await admin.pedir('post', `/cuotas/${(await cuotaDe(JULIA)).id}/anulacion`, MOTIVO);
      expect(await sinCuota()).toMatchObject([{ id: JULIA, importeSugerido: '27000.00', anulada: true }]);
      expect((await agregar(JULIA, '27000')).status).toBe(201);
    });

    it('no se agrega a un alumno de baja, a un mes sin abrir ni con importe cero', async () => {
      expect((await agregar(LUCAS)).status).toBe(422);
      expect((await agregar(TOMAS, '12000', '2027-05')).status).toBe(409);
      expect((await agregar(TOMAS, '0')).status).toBe(400);
      expect((await agregar('999')).status).toBe(404);
      expect(await sinCuota('2027-05')).toEqual([]);
    });
  });

  describe('condonar o anular un recargo (RN-10, RN-33)', () => {
    it.each(['condonacion', 'anulacion'] as const)('la %s lo saca de la deuda y queda en el historial', async (accion) => {
      const cuota = await cuotaDe(CAMILA);
      const id = await recargar(cuota.id, 3000);
      expect(await consultar(cuota.id)).toMatchObject({ recargo: '3000.00', saldo: '33000.00' });
      expect((await admin.pedir('post', `/recargos/${id}/${accion}`, { motivo: '' })).status).toBe(400);
      const { status, body } = (await admin.pedir('post', `/recargos/${id}/${accion}`, { motivo: 'Avisó que cobraba tarde' })) as { status: number; body: Cuota };
      expect(status).toBe(200);
      expect(body).toMatchObject({
        recargo: '0.00', saldo: '30000.00',
        recargos: [{ importe: '3000.00', estado: accion === 'condonacion' ? 'condonado' : 'anulado', cierre: { por: 'admin@escuela-demo.test', motivo: 'Avisó que cobraba tarde' } }],
      });
      expect(error(await admin.pedir('post', `/recargos/${id}/${accion}`, MOTIVO))).toEqual([409, 'El recargo ya estaba condonado o anulado.']);
      expect((await prueba.acciones('recargo', id)).map((a) => a.accion)).toEqual([accion === 'condonacion' ? 'condonar_recargo' : 'anular_recargo']);
    });

    it('uno condonado no se vuelve a aplicar', async () => {
      const cuota = await cuotaDe(CAMILA);
      await admin.pedir('post', `/recargos/${await recargar(cuota.id, 3000)}/condonacion`, MOTIVO);
      await expect(recargar(cuota.id, 3000)).rejects.toThrow('ux_recargo_escalon');
    });

    it('si ya estaba pagado, lo pagado pasa a otra deuda', async () => {
      const cuota = await cuotaDe(CAMILA);
      const id = await recargar(cuota.id, 3000);
      await pagar(CAMILA, 3000, '2027-04-14');
      await imputar(CAMILA, 'recargo', id, 3000);
      await admin.pedir('post', `/recargos/${id}/condonacion`, MOTIVO);
      expect(await cuotaDe(CAMILA, '2027-02')).toMatchObject({ pagado: '3000.00' });
      expect(await aFavor(CAMILA)).toBe(0);
      expect((await admin.pedir('post', '/recargos/999999/condonacion', MOTIVO)).status).toBe(404);
    });
  });

  describe('a la vez que otras operaciones', () => {
    const anular = (): Promise<Response> => admin.pedir('post', '/meses/2027-04/apertura/anulacion', MOTIVO);

    it('ajustar o agregar mientras se anula la apertura no deja cuotas vigentes en un mes anulado', async () => {
      const cuotas = (await listar()).datos;
      const respuestas = await Promise.all([anular(), ...cuotas.map(({ id, importe }) => ajustar(id, importe, '1000')), admin.pedir('post', '/cuotas', { periodo: '2027-04', alumnoId: TOMAS, importe: '1' })]);
      expect(respuestas[0].status).toBe(200);
      expect(respuestas.slice(1).every(({ status }) => status === 201 || status === 409)).toBe(true);
      expect((await listar()).datos.every(({ estado }) => estado === 'anulada')).toBe(true);
    });

    it('un cambio de grupo familiar mientras se anula la apertura no se traba', async () => {
      // Un cambio de grupo familiar toma la escuela y después a los alumnos. Mientras tanto, la anulación espera sin tomar a ninguno.
      await prueba.dueno.query('begin; select 1 from escuela where id = 1 for no key update');
      const anulacion = anular();
      try {
        await new Promise((listo) => setTimeout(listo, 500));
        await prueba.dueno.query('select 1 from alumno where escuela_id = 1 for no key update nowait');
      } finally {
        await prueba.dueno.query('commit');
      }
      expect((await anulacion).status).toBe(200);
    });
  });

  it('un mes que ya terminó se puede anular, pero no volver a abrir (PR-CU10-10)', async () => {
    await pagar(TOMAS, 40000, '2027-04-01');
    await admin.pedir('post', '/meses/2027-04/apertura/anulacion', MOTIVO);
    await abrir();
    expect(await cuotaDe(TOMAS)).toMatchObject({ pagado: '13000.00' });
    enLaFecha('2027-05-03');
    admin = await ingresar();
    await admin.pedir('post', '/meses/2027-05/apertura', { ...APERTURA, fechaVencimiento: '2027-05-12' });
    expect((await admin.pedir('post', '/meses/2027-04/apertura/anulacion', MOTIVO)).body).toMatchObject({ estado: 'anulado', puedeAbrirse: false });
    // Lo que había pagado abril paga mayo: nadie queda debiendo con saldo a favor.
    expect(await cuotaDe(TOMAS, '2027-05')).toMatchObject({ pagado: '13000.00' });
    expect(await aFavor(TOMAS)).toBe(0);
    expect((await admin.pedir('post', '/meses/2027-04/apertura', APERTURA)).status).toBe(422);
  });

  it('otra escuela no ve ni corrige estas cuotas', async () => {
    const { id } = await cuotaDe(CAMILA);
    const recargo = await recargar(id, 3000);
    await prueba.dueno.query(`
      insert into escuela (nombre, codigo, estado, fecha_alta) values ('Club Vecino', 'club-vecino', 'activa', '2027-01-05');
      insert into configuracion (escuela_id, dia_vencimiento, descuento_hermanos) values (2, 10, 0);
      with u as (insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena)
        select 'vecino@escuela-demo.test', true, 'activo', false, contrasena_hash, 0, false from usuario where id = 2 returning id)
      insert into usuario_escuela select id, 2, 'activo', '2027-01-05' from u`);
    const vecino = new Navegador(prueba.app);
    expect((await vecino.ingresar({ mail: 'vecino@escuela-demo.test', contrasena: 'demo1234' })).status).toBe(201);
    expect((await vecino.pedir('get', '/cuotas')).body).toMatchObject({ total: 0 });
    for (const [metodo, ruta, cuerpo] of [
      ['get', `/cuotas/${id}`, undefined], ['post', `/cuotas/${id}/anulacion`, MOTIVO], ['post', `/cuotas/${id}/ajustes`, { importeAnterior: '30000', importeNuevo: '1', motivo: 'x' }],
      ['post', `/recargos/${recargo}/condonacion`, MOTIVO], ['post', `/recargos/${recargo}/anulacion`, MOTIVO],
    ] as const) {
      expect((await vecino.pedir(metodo, ruta, cuerpo)).status, ruta).toBe(404);
    }
    expect((await vecino.pedir('post', '/meses/2027-04/apertura/anulacion', MOTIVO)).status).toBe(409);
    expect(await consultar(id)).toMatchObject({ estado: 'por_vencer', saldo: '33000.00', recargos: [{ estado: 'vigente' }] });
  });

  it('en modo soporte se consulta pero no se corrige', async () => {
    const { id } = await cuotaDe(TOMAS);
    const soporte = new Navegador(prueba.app);
    await soporte.ingresar(SUPERADMIN_DE_PRUEBA);
    expect((await soporte.pedir('get', '/cuotas')).status).toBe(403);
    await soporte.pedir('post', '/plataforma/escuelas/1/soporte');
    expect((await soporte.pedir('get', `/cuotas/${id}`)).status).toBe(200);
    for (const [metodo, ruta, cuerpo] of [
      ['post', '/meses/2027-04/apertura/anulacion', MOTIVO], ['post', '/meses/2027-05/sin-cobro', undefined], ['delete', '/meses/2027-01/sin-cobro', undefined],
      ['post', `/cuotas/${id}/anulacion`, MOTIVO], ['post', `/cuotas/${id}/ajustes`, { importeAnterior: '27000', importeNuevo: '1', motivo: 'x' }],
      ['post', '/cuotas', { periodo: '2027-04', alumnoId: LUCAS, importe: '1' }], ['post', '/recargos/1/condonacion', MOTIVO],
    ] as const) {
      expect((await soporte.pedir(metodo, ruta, cuerpo)).status, ruta).toBe(403);
    }
  });
});
