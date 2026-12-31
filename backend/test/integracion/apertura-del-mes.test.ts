import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Mes, Meses, Montos } from '../../src/cuotas/cuotas.esquemas.js';
import type { FichaDeAlumno } from '../../src/alumnos/alumnos.esquemas.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #66 y #67 (CU-09, CU-10) y casos PR-CU10-01 a 05, con los datos ficticios de la escuela 1 y el reloj en
// abril de 2027: febrero y marzo están abiertos. Activos: Tomás y Julia (hermanos), Bruno, Camila y Mía. Lucas está de baja.
const [TOMAS, JULIA, BRUNO, CAMILA, LUCAS, MIA] = ['1', '2', '3', '4', '5', '6'];
const APERTURA = { monto: '30000.00', montoPropuesto: '30000.00' as string | null, esMontoNuevo: false, fechaVencimiento: '2027-04-12', recargos: [{ porcentaje: 10, fechaAplicacion: null as string | null }] };

describe('monto de la cuota y apertura del mes (#66, #67)', () => {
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
  /** Vuelve a como estaba antes de abrir abril. */
  const borrarAbril = (): Promise<unknown> =>
    prueba.dueno.query(`
      delete from imputacion where cuota_id in (select c.id from cuota c join mes m on m.id = c.mes_id where m.anio = 2027 and m.mes >= 4)
        or pago_id in (select p.id from pago p join operacion o on o.id = p.operacion_id where o.descripcion = 'De esta prueba');
      delete from pago where operacion_id in (select id from operacion where descripcion = 'De esta prueba');
      delete from operacion where descripcion = 'De esta prueba';
      delete from cuota where mes_id in (select id from mes where anio = 2027 and mes >= 4);
      delete from mes_recargo where mes_id in (select id from mes where anio = 2027 and mes >= 4);
      delete from mes where anio = 2027 and mes >= 4;
      delete from monto_cuota where fecha_desde > '2027-01-01';`);

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar();
  });
  afterAll(() => prueba?.detener());
  beforeEach(async () => {
    await borrarAbril();
    await prueba.dueno.query('delete from sesion');
    enLaFecha('2027-04-05');
    admin = await ingresar();
  });

  const abrir = (cambios: object = {}, quien = admin): Promise<Response> => quien.pedir('post', '/meses/2027-04/apertura', { ...APERTURA, ...cambios });
  const consultar = async (periodo = '2027-04'): Promise<Mes> => (await admin.pedir('get', `/meses/${periodo}`)).body as Mes;
  const pagar = async (alumno: string, ...importes: number[]): Promise<void> => {
    for (const importe of importes) {
      await prueba.dueno.query(
        `with o as (insert into operacion values (gen_random_uuid(), 1, 1, $2, '2027-03-20', now(), 2, 'De esta prueba', false, 'confirmada') returning id)
         insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado) select 1, id, 1, $1, 'cuotas', $2, 'vigente' from o`,
        [alumno, importe],
      );
    }
  };
  /** El importe y el saldo de las cuotas de cada alumno, por mes. */
  const cuotas = async (mes = 4): Promise<Record<string, [number, number]>> =>
    Object.fromEntries(
      (
        await prueba.dueno.query<{ alumno_id: string; importe: string; saldo: string }>(
          "select d.alumno_id, d.importe, d.saldo from v_deuda d join cuota c on c.id = d.deuda_id and d.tipo = 'cuota' join mes m on m.id = c.mes_id where m.anio = 2027 and m.mes = $1",
          [mes],
        )
      ).rows.map(({ alumno_id, importe, saldo }) => [alumno_id, [Number(importe), Number(saldo)]]),
    );

  describe('monto de la cuota (RN-01, RN-02)', () => {
    const montos = async (): Promise<Montos['montos']> => ((await admin.pedir('get', '/montos-cuota')).body as Montos).montos;
    const agregar = (monto: string, fechaDesde: string): Promise<Response> => admin.pedir('post', '/montos-cuota', { monto, fechaDesde });

    it('un monto nuevo rige desde su fecha, el anterior queda en el historial y las cuotas generadas no cambian', async () => {
      const antes = await cuotas(3);
      expect((await agregar('35000', '2027-04-20')).status).toBe(201);
      expect(await montos()).toMatchObject([
        { monto: '35000.00', fechaDesde: '2027-04-20', estado: 'futuro' },
        { monto: '30000.00', fechaDesde: '2027-01-01', estado: 'vigente' },
      ]);
      enLaFecha('2027-04-19');
      admin = await ingresar();
      expect((await montos()).map(({ estado }) => estado)).toEqual(['futuro', 'vigente']);
      enLaFecha('2027-04-20');
      admin = await ingresar();
      const [nuevo, viejo] = await montos();
      expect([nuevo?.estado, viejo?.estado]).toEqual(['vigente', 'anterior']);
      expect((await consultar()).monto).toBe('35000.00');
      expect(await cuotas(3)).toEqual(antes);
      expect((await prueba.acciones('monto_cuota', nuevo!.id)).map(({ accion }) => accion)).toEqual(['registrar_monto']);
    });

    it.each([
      ['cero', '0', '2027-05-01', 400, 'mayor que cero'],
      ['negativo', '-100', '2027-05-01', 400, 'número positivo'],
      ['tres decimales', '100.555', '2027-05-01', 400, 'dos decimales'],
      ['una fecha que no existe', '35000', '2027-02-30', 400, 'La fecha no existe'],
      ['una fecha repetida', '35000', '2027-05-01', 409, 'Ya hay un monto que rige desde esa fecha'],
      ['un mes que ya pasó', '35000', '2027-03-31', 422, 'no puede ser anterior al mes en curso'],
    ])('rechaza %s con un mensaje claro', async (_, monto, fecha, estado, mensaje) => {
      await agregar('33000', '2027-05-01');
      const respuesta = await agregar(monto, fecha);
      expect(respuesta.status).toBe(estado);
      expect((respuesta.body as { detail: string }).detail).toContain(mensaje);
      expect(await montos()).toHaveLength(2);
    });
  });

  describe('los meses y lo que se propone', () => {
    it('lista los doce meses con su estado', async () => {
      const { anio, mesEnCurso, meses } = (await admin.pedir('get', '/meses')).body as Meses;
      expect([anio, mesEnCurso, meses.length]).toEqual([2027, '2027-04', 12]);
      expect(meses.slice(0, 5).map(({ estado, puedeAbrirse }) => [estado, puedeAbrirse])).toEqual([
        ['sin_cobro', false], ['abierto', false], ['abierto', false], ['sin_abrir', true], ['sin_abrir', false],
      ]);
      expect(meses[1]).toMatchObject({ periodo: '2027-02', monto: '30000.00', fechaVencimiento: '2027-02-10' });
      expect(((await admin.pedir('get', '/meses?anio=2026')).body as Meses).meses.every(({ estado }) => estado === 'sin_abrir')).toBe(true);
      expect((await admin.pedir('get', '/meses?anio=1900')).status).toBe(400);
      for (const periodo of ['2027-13', '2027-4', '1999-01', 'abril']) expect((await admin.pedir('get', `/meses/${periodo}`)).status).toBe(404);
    });

    it('propone el monto, el vencimiento, los recargos y cuántas cuotas se generarían', async () => {
      await pagar(MIA, 40000);
      expect(await consultar()).toEqual({
        periodo: '2027-04', estado: 'sin_abrir', puedeAbrirse: true, monto: '30000.00', fechaVencimiento: '2027-04-10',
        recargos: [{ porcentaje: 10, alVencer: true, fechaAplicacion: '2027-04-11' }], descuentoHermanos: 10,
        abiertoEn: null, abiertoPor: null, anulaciones: [], resumen: { cuotas: 5, conDescuento: 2, conSaldoAFavor: 1 },
      });
    });
  });

  describe('la apertura', () => {
    it('genera una cuota por alumno activo, con descuento a los dos hermanos y ninguna al dado de baja (PR-CU10-01, 02)', async () => {
      const respuesta = await abrir({ recargos: [{ porcentaje: 10, fechaAplicacion: null }, { porcentaje: 5, fechaAplicacion: '2027-04-20' }] });
      expect(respuesta.status).toBe(201);
      const mes = respuesta.body as Mes;
      expect(mes).toMatchObject({
        estado: 'abierto', puedeAbrirse: false, monto: '30000.00', fechaVencimiento: '2027-04-12', abiertoPor: 'admin@escuela-demo.test',
        recargos: [{ porcentaje: 10, alVencer: true, fechaAplicacion: '2027-04-13' }, { porcentaje: 5, alVencer: false, fechaAplicacion: '2027-04-20' }],
        resumen: { cuotas: 5, conDescuento: 2, conSaldoAFavor: 0 },
      });
      expect(await consultar()).toEqual(mes);
      const generadas = await cuotas();
      expect(generadas).toEqual({ [TOMAS]: [27000, 27000], [JULIA]: [27000, 27000], [BRUNO]: [30000, 30000], [CAMILA]: [30000, 30000], [MIA]: [30000, 30000] });
      expect(generadas[LUCAS]).toBeUndefined();
      const { rows } = await prueba.dueno.query<{ id: string }>('select id from mes where anio = 2027 and mes = 4');
      expect((await prueba.acciones('mes', rows[0]!.id)).map(({ accion }) => accion)).toEqual(['abrir_mes']);
    });

    it('el descuento se redondea al peso, y sin descuento el monto queda como se cargó', async () => {
      await abrir({ monto: '30005.50' });
      const generadas = await cuotas();
      // 30.005,50 menos el 10 % son 27.004,95.
      expect(generadas[TOMAS]).toEqual([27005, 27005]);
      expect(generadas[BRUNO]).toEqual([30005.5, 30005.5]);
    });

    it('con el hermano dado de baja, el que queda no tiene descuento y su cuota anterior no cambia', async () => {
      const marzo = await cuotas(3);
      await prueba.dueno.query("update permanencia set fecha_baja = '2027-04-01', baja_por = 2, motivo_baja = 'Prueba' where alumno_id = $1", [JULIA]);
      try {
        await abrir();
        const abril = await cuotas();
        expect(abril[TOMAS]).toEqual([30000, 30000]);
        expect(abril[JULIA]).toBeUndefined();
        expect(await cuotas(3)).toEqual(marzo);
      } finally {
        await prueba.dueno.query('update permanencia set fecha_baja = null, baja_por = null, motivo_baja = null where alumno_id = $1', [JULIA]);
      }
    });

    it('descuenta los saldos a favor, primero de lo más viejo (RN-14, RN-15, PR-CU10-03, 04)', async () => {
      // Debe febrero y marzo, 60.000: lo que sobra va a abril.
      await pagar(CAMILA, 50000, 15000);
      // Paga los tres meses con dos pagos, y le quedan 5.000.
      await pagar(MIA, 80000, 15000);
      // No llega a cubrir marzo: abril queda completo.
      await pagar(BRUNO, 1000);
      expect((await abrir()).body).toMatchObject({ resumen: { conSaldoAFavor: 2 } });
      const [marzo, abril] = [await cuotas(3), await cuotas()];
      expect([marzo[CAMILA], abril[CAMILA]]).toEqual([[30000, 0], [30000, 25000]]);
      expect([marzo[MIA], abril[MIA]]).toEqual([[30000, 0], [30000, 0]]);
      expect([marzo[BRUNO]?.[1], abril[BRUNO]?.[1]]).toEqual([26000, 30000]);
      const saldos = await prueba.dueno.query<{ alumno_id: string; saldo: string }>('select alumno_id, sum(saldo) as saldo from v_saldo_a_favor where saldo <> 0 group by alumno_id');
      expect(saldos.rows).toEqual([{ alumno_id: MIA, saldo: '5000.00' }]);
      const ficha = (await admin.pedir('get', `/alumnos/${CAMILA}`)).body as FichaDeAlumno;
      // Los 25.000 de abril más los 10.000 que debe del torneo: un pago de cuotas no los toca.
      expect(ficha.deuda).toMatchObject({ total: '35000.00', aFavor: '0.00' });
    });

    it('dos administradores que abren a la vez, o el pedido repetido: vale la primera (PR-CU10-05)', async () => {
      await pagar(CAMILA, 95000);
      const otro = await ingresar();
      const respuestas = await Promise.all([abrir(), abrir({ monto: '99000' }, otro), abrir(), abrir({}, otro)]);
      expect(respuestas.map(({ status }) => status).sort()).toEqual([201, 409, 409, 409]);
      const repetido = await abrir();
      expect(repetido.status).toBe(409);
      expect((repetido.body as { detail: string }).detail).toContain('El mes ya está abierto');
      const generadas = await prueba.dueno.query<{ n: string; alumnos: string }>('select count(*) as n, count(distinct alumno_id) as alumnos from cuota c join mes m on m.id = c.mes_id where m.anio = 2027 and m.mes = 4');
      expect(generadas.rows).toEqual([{ n: '5', alumnos: '5' }]);
      expect((await cuotas())[CAMILA]?.[1]).toBe(0);
    });

    it('un mes anulado se puede abrir de nuevo, con otras condiciones', async () => {
      await abrir({ recargos: [{ porcentaje: 10, fechaAplicacion: null }, { porcentaje: 5, fechaAplicacion: '2027-04-20' }] });
      await prueba.dueno.query(`
        update cuota set estado = 'anulada', anulada_por = 2, anulada_en = now(), motivo_anulacion = 'Prueba' where mes_id = (select id from mes where anio = 2027 and mes = 4);
        update mes set estado = 'anulado' where anio = 2027 and mes = 4;`);
      expect(await consultar()).toMatchObject({ estado: 'anulado', puedeAbrirse: true, fechaVencimiento: '2027-04-10', resumen: { cuotas: 5 } });
      enLaFecha('2027-04-06');
      admin = await ingresar();
      expect((await abrir({ monto: '31000' })).body).toMatchObject({ estado: 'abierto', monto: '31000.00', recargos: [{ porcentaje: 10 }], resumen: { cuotas: 5 } });
      expect((await cuotas())[BRUNO]).toEqual([31000, 31000]);
    });

    it('si se pide, el monto cambiado pasa a ser el de la escuela; si no, vale solo para el mes', async () => {
      await abrir({ monto: '32000' });
      const historial = async (): Promise<string[]> => ((await admin.pedir('get', '/montos-cuota')).body as Montos).montos.map(({ monto }) => monto);
      expect(await historial()).toEqual(['30000.00']);
      await borrarAbril();
      expect((await abrir({ monto: '32000', esMontoNuevo: true })).status).toBe(201);
      expect(await historial()).toEqual(['32000.00', '30000.00']);
    });

    it('si el monto nuevo choca con uno que rige desde hoy, no se abre nada', async () => {
      await admin.pedir('post', '/montos-cuota', { monto: '33000', fechaDesde: '2027-04-05' });
      const choque = await abrir({ monto: '34000', montoPropuesto: '33000', esMontoNuevo: true });
      expect([choque.status, (choque.body as { codigo: string }).codigo]).toEqual([422, 'RN-02']);
      expect((await consultar()).estado).toBe('sin_abrir');
      expect(await cuotas()).toEqual({});
      expect((await abrir({ monto: '33000', montoPropuesto: '33000', esMontoNuevo: true })).status).toBe(201);
    });

    it('si el monto de la escuela cambió después de mostrar la propuesta, no abre con el viejo', async () => {
      await admin.pedir('post', '/montos-cuota', { monto: '35000', fechaDesde: '2027-04-05' });
      const respuesta = await abrir();
      expect([respuesta.status, (respuesta.body as { detail: string }).detail]).toEqual([409, expect.stringContaining('cambió mientras tanto')]);
      expect(await cuotas()).toEqual({});
    });

    it('mientras se cambia un grupo familiar, espera sin trabarse; una espera larga responde 503', async () => {
      await prueba.dueno.query('begin; select 1 from escuela where id = 1 for no key update');
      const apertura = abrir();
      await new Promise((listo) => setTimeout(listo, 300));
      // El cambio de grupo toma a los alumnos en cualquier orden: la apertura todavía no tiene que haber tomado a ninguno.
      await prueba.dueno.query('select 1 from alumno where escuela_id = 1 order by id desc for update nowait');
      // Los demás pedidos tienen 5 segundos: el que espera más no guarda nada.
      const cambio = admin.pedir('delete', `/alumnos/${CAMILA}/grupo-familiar`);
      await new Promise((listo) => setTimeout(listo, 5500));
      await prueba.dueno.query('commit');
      expect((await cambio).status).toBe(503);
      expect((await apertura).status).toBe(201);
    }, 20_000);

    it.each([
      ['el mes pasado', '2027-03', {}, 422],
      ['el mes que viene', '2027-05', {}, 422],
      ['un vencimiento que ya pasó', '2027-04', { fechaVencimiento: '2027-04-04' }, 422],
      ['un recargo antes del vencimiento', '2027-04', { recargos: [{ porcentaje: 10, fechaAplicacion: '2027-04-12' }] }, 422],
      ['sin recargos', '2027-04', { recargos: [] }, 400],
      ['un monto en cero', '2027-04', { monto: '0' }, 400],
      ['un mes que no existe', '2027-13', {}, 404],
    ])('rechaza %s y no genera nada', async (_, periodo, cambios, estado) => {
      expect((await admin.pedir('post', `/meses/${periodo}/apertura`, { ...APERTURA, ...cambios })).status).toBe(estado);
      expect(await cuotas()).toEqual({});
    });

    it('un mes sin cobro no se abre', async () => {
      await prueba.dueno.query("insert into mes (escuela_id, anio, mes, estado, sin_cobro_por, sin_cobro_en) values (1, 2027, 4, 'sin_cobro', 2, now())");
      expect(await consultar()).toMatchObject({ estado: 'sin_cobro', puedeAbrirse: false, monto: null, recargos: [] });
      const respuesta = await abrir();
      expect([respuesta.status, (respuesta.body as { detail: string }).detail]).toEqual([409, 'El mes está marcado como sin cobro.']);
    });

    it('el modo soporte consulta pero no abre, y otra escuela no ve estos meses', async () => {
      const soporte = new Navegador(prueba.app);
      await soporte.ingresar(SUPERADMIN_DE_PRUEBA);
      expect((await soporte.pedir('get', '/meses')).status).toBe(403);
      expect((await soporte.pedir('post', '/plataforma/escuelas/1/soporte')).status).toBeLessThan(300);
      expect((await soporte.pedir('get', '/meses')).status).toBe(200);
      expect((await abrir({}, soporte)).status).toBe(403);
      expect(await cuotas()).toEqual({});
    });

    it('sin monto cargado propone completarlo, y sin alumnos activos abre sin cuotas', async () => {
      await prueba.dueno.query("update monto_cuota set fecha_desde = '2028-01-01'; alter table permanencia disable row level security;");
      await prueba.dueno.query("update permanencia set fecha_baja = '2027-04-01', baja_por = 2, motivo_baja = 'Todos' where fecha_baja is null");
      try {
        expect(await consultar()).toMatchObject({ monto: null, resumen: { cuotas: 0, conDescuento: 0, conSaldoAFavor: 0 } });
        const sinMonto = await abrir({ montoPropuesto: null });
        expect([sinMonto.status, (sinMonto.body as { codigo: string }).codigo]).toEqual([422, 'RN-01']);
        expect((await abrir({ montoPropuesto: null, esMontoNuevo: true })).body).toMatchObject({ estado: 'abierto', resumen: { cuotas: 0 } });
      } finally {
        await prueba.dueno.query("update permanencia set fecha_baja = null, baja_por = null, motivo_baja = null where motivo_baja = 'Todos'; alter table permanencia enable row level security; delete from monto_cuota where fecha_desde < '2028-01-01'; update monto_cuota set fecha_desde = '2027-01-01';");
      }
    });

    it('con 2.000 alumnos activos y tres años de historia termina bien dentro del tiempo del servidor', async () => {
      await prueba.dueno.query(`
        insert into grupo_familiar (escuela_id) select 1 from generate_series(1, 300);
        insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio, grupo_familiar_id)
          select 1, (60000000 + n)::text, 'Nombre ' || n, 'Volumen', '2015-01-01', 'Calle ' || n, case when n <= 600 then (select max(id) from grupo_familiar) - (n % 300) end from generate_series(1, 2000) n;
        insert into permanencia (escuela_id, alumno_id, fecha_alta, alta_por) select 1, id, '2024-01-01', 2 from alumno where apellido = 'Volumen';
        insert into mes (escuela_id, anio, mes, estado, monto, fecha_vencimiento, abierto_por, abierto_en)
          select 1, extract(year from f), extract(month from f), 'abierto', 20000, f + interval '9 days', 2, f from generate_series(timestamp '2024-01-01', '2026-12-01', '1 month') f;
        insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado)
          select 1, m.id, a.id, m.abierto_en, 20000, 0, 'vigente' from mes m cross join alumno a where m.anio < 2027 and a.apellido = 'Volumen';
        insert into operacion select gen_random_uuid(), 1, 1, 750000, '2027-03-01', now(), 2, 'Volumen ' || id, false, 'confirmada' from alumno where apellido = 'Volumen' and id % 4 > 0;
        insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado)
          select 1, o.id, 1, substr(o.descripcion, 9)::bigint, 'cuotas', 750000, 'vigente' from operacion o where o.descripcion like 'Volumen %';
        analyze;`);
      const inicio = performance.now();
      const respuesta = await abrir();
      const demora = Math.round(performance.now() - inicio);
      console.info(`Apertura con 2.005 alumnos activos y 55.500 imputaciones: ${demora} ms`);
      expect(respuesta.status).toBe(201);
      expect(respuesta.body).toMatchObject({ resumen: { cuotas: 2005, conDescuento: 602, conSaldoAFavor: 1500 } });
      expect(demora).toBeLessThan(15_000);
      const diferencia = await prueba.dueno.query("select count(*) as n from v_deuda d join alumno a on a.id = d.alumno_id where a.apellido = 'Volumen' and a.id % 4 > 0 and d.vencimiento < '2027-01-01' and d.saldo <> 0");
      expect(diferencia.rows).toEqual([{ n: '0' }]);

      // Las demás operaciones que recorren la escuela completa (#68, #69).
      const medir = async (metodo: 'get' | 'post', ruta: string, limite: number, cuerpo?: object): Promise<Response> => {
        const comienzo = performance.now();
        const resultado = await admin.pedir(metodo, ruta, cuerpo);
        const milisegundos = Math.round(performance.now() - comienzo);
        console.info(`${metodo} ${ruta} con 74.000 cuotas: ${milisegundos} ms`);
        expect(resultado.status).toBe(200);
        expect(milisegundos).toBeLessThan(limite);
        return resultado;
      };
      await medir('get', '/cuotas?periodo=2027-04', 2000);
      await medir('get', '/cuotas?estado=vencida', 4000);
      await medir('get', '/meses/2027-04/alumnos-sin-cuota', 2000);
      expect((await medir('post', '/meses/2027-04/apertura/anulacion', 15_000, { motivo: 'Prueba de volumen' })).body).toMatchObject({ estado: 'anulado' });
    }, 60_000);
  });
});
