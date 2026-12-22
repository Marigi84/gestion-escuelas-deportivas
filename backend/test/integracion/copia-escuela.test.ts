import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { BaseDeDatos, type ContextoDeEscuela } from '../../src/comun/base-de-datos.js';
import { CONFIGURACION } from '../../src/comun/configuracion.js';
import { RelojDeNegocio } from '../../src/comun/reloj-de-negocio.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { type CopiaEscuela, esquemaDeCopiaEscuela } from '../../src/sincronizacion/sincronizacion.esquemas.js';
import { SincronizacionService } from '../../src/sincronizacion/sincronizacion.service.js';
import { type BaseDePrueba, levantarBase } from './base-de-prueba.js';

// PRUEBA DE CONCEPTO de pagos sin conexión (issue #39): la copia de la escuela de ADR-012.
// La escuela 1 de los datos ficticios (V100) es la de la sesión provisoria; el usuario 2 es su administrador.

/** Cuenta cada consulta que el servicio le hace a la transacción (raw o de modelo), sin importar cómo la escriba. */
function contarConsultas(baseDeDatos: BaseDeDatos): { base: BaseDeDatos; consultas: () => number } {
  let total = 0;
  const envolver = <T extends object>(objeto: T): T =>
    new Proxy(objeto, {
      get(destino, propiedad) {
        const valor: unknown = Reflect.get(destino, propiedad);
        if (typeof valor === 'function') {
          return (...argumentos: unknown[]): unknown => {
            total++;
            return (valor as (...a: unknown[]) => unknown).apply(destino, argumentos);
          };
        }
        return typeof valor === 'object' && valor !== null ? envolver(valor) : valor;
      },
    });
  const base = {
    enEscuela: (contexto: ContextoDeEscuela, trabajo: Parameters<BaseDeDatos['enEscuela']>[1]) =>
      baseDeDatos.enEscuela(contexto, (tx) => trabajo(envolver(tx))),
  } as unknown as BaseDeDatos;
  return { base, consultas: () => total };
}

describe('Copia de la escuela para uso sin conexión (ADR-012)', () => {
  let base: BaseDePrueba;
  let baseDeDatos: BaseDeDatos;
  let app: INestApplication<App>;
  let appProduccion: INestApplication<App>;
  let escuela2: ContextoDeEscuela;

  const pedirCopia = async (): Promise<CopiaEscuela> => {
    const respuesta = await request(app.getHttpServer()).get('/api/v1/copia-escuela');
    expect(respuesta.status).toBe(200);
    // La copia es la que promete el contrato: ni le falta ni le sobra ningún campo.
    expect(esquemaDeCopiaEscuela.parse(respuesta.body)).toEqual(respuesta.body);
    return respuesta.body as CopiaEscuela;
  };
  const alumno = (copia: CopiaEscuela, nombre: string): CopiaEscuela['alumnos'][number] => {
    const encontrado = copia.alumnos.find((a) => a.nombre === nombre);
    if (!encontrado) throw new Error(`Falta el alumno ${nombre} en la copia`);
    return encontrado;
  };

  const comoDueno = async <T>(trabajo: (cliente: Client) => Promise<T>): Promise<T> => {
    const dueno = new Client({ connectionString: base.urlDueno });
    await dueno.connect();
    try {
      return await trabajo(dueno);
    } finally {
      await dueno.end();
    }
  };

  /** Agrega alumnos activos con una cuota de marzo cada uno a la segunda escuela. */
  const agregarAlumnosAEscuela2 = (desde: number, cantidad: number): Promise<void> =>
    comoDueno(async (dueno) => {
      const id = escuela2.escuelaId.toString();
      const mes = await dueno.query<{ id: string }>('select id from mes where escuela_id = $1 and mes = 3', [id]);
      for (let i = desde; i < desde + cantidad; i++) {
        const nuevo = await dueno.query<{ id: string }>(
          `insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio)
           values ($1, $2, 'Alumno', $3, date '2015-05-05', 'Calle Falsa 123') returning id`,
          [id, `3100${String(i).padStart(4, '0')}`, `Dos${i}`],
        );
        const alumnoId = nuevo.rows[0]?.id ?? '';
        await dueno.query(`insert into permanencia (escuela_id, alumno_id, fecha_alta, alta_por) values ($1, $2, date '2027-02-01', 2)`, [id, alumnoId]);
        await dueno.query(
          `insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado)
           values ($1, $2, $3, timestamptz '2027-03-01 09:00-03', 20000, 0, 'vigente')`,
          [id, mes.rows[0]?.id, alumnoId],
        );
      }
    });

  beforeAll(async () => {
    base = await levantarBase();
    process.env.ENTORNO = 'prueba';
    process.env.DATABASE_URL = base.urlApp;
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication({ logger: false });
    configurarAplicacion(app);
    await app.init();
    baseDeDatos = app.get(BaseDeDatos);

    const moduloProduccion = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIGURACION)
      .useValue({ entorno: 'produccion', urlBaseDeDatos: base.urlApp })
      .compile();
    appProduccion = moduloProduccion.createNestApplication({ logger: false });
    configurarAplicacion(appProduccion);
    await appProduccion.init();

    // Segunda escuela, con sus propios alumnos y deuda: no tiene que aparecer en la copia de la escuela 1.
    await comoDueno(async (dueno) => {
      const { rows } = await dueno.query<{ id: string }>(
        `insert into escuela (nombre, codigo, estado, fecha_alta)
         values ('Escuela Deportiva Dos', 'escuela-dos', 'activa', date '2027-01-05') returning id`,
      );
      const id = rows[0]?.id ?? '';
      await dueno.query('insert into escuela_forma_pago values ($1, 1)', [id]);
      await dueno.query('insert into numerador_recibo values ($1, 0)', [id]);
      await dueno.query('insert into usuario_escuela values (2, $1, $2, $3::date)', [id, 'activo', '2027-01-05']);
      await dueno.query(
        `insert into mes (escuela_id, anio, mes, estado, monto, fecha_vencimiento, abierto_por, abierto_en)
         values ($1, 2027, 3, 'abierto', 20000, date '2027-03-10', 2, timestamptz '2027-03-01 09:00-03')`,
        [id],
      );
      escuela2 = { escuelaId: BigInt(id), usuarioId: 2n };
    });
    await agregarAlumnosAEscuela2(1, 3);
  });

  afterAll(async () => {
    await app?.close();
    await appProduccion?.close();
    await base?.contenedor.stop();
  });

  it('trae la escuela, los alumnos activos y los dados de baja con deuda de la escuela 1, ninguno de otra escuela', async () => {
    const copia = await pedirCopia();
    expect(copia.escuela).toEqual({ codigo: 'escuela-demo', nombre: 'Escuela Deportiva Demo' });
    expect(Number.isNaN(Date.parse(copia.generadaEn))).toBe(false);
    // Lucas (5) se dio de baja el 28/02/2027 pero debe febrero: está, marcado como no activo, porque puede
    // pagar lo que debe sin volver a darlo de alta (RN-32). Los de la escuela 2 no están.
    expect(copia.alumnos.map((a) => `${a.id} ${a.nombre} ${a.apellido} ${a.activo ? 'activo' : 'de baja'}`)).toEqual([
      '2 Julia Ejemplo activo',
      '1 Tomás Ejemplo activo',
      '3 Bruno Muestra activo',
      '6 Mía Muestra activo',
      '4 Camila Prueba activo',
      '5 Lucas Prueba de baja',
    ]);
    expect(copia.alumnos.some((a) => a.apellido.startsWith('Dos'))).toBe(false);
  });

  it('cada alumno trae categoría y grupo familiar, y nada más: ninguna columna de salud ni datos personales', async () => {
    const copia = await pedirCopia();
    for (const a of copia.alumnos) {
      expect(Object.keys(a).sort()).toEqual(['activo', 'apellido', 'categoria', 'deuda', 'grupoFamiliarId', 'id', 'nombre']);
    }
    expect(Object.keys(copia).sort()).toEqual(['alumnos', 'escuela', 'formasPago', 'generadaEn']);
    expect(alumno(copia, 'Tomás')).toMatchObject({ id: '1', categoria: '2015', grupoFamiliarId: '1' });
    expect(alumno(copia, 'Julia')).toMatchObject({ id: '2', categoria: '2017', grupoFamiliarId: '1' });
    expect(alumno(copia, 'Bruno')).toMatchObject({ categoria: '2015', grupoFamiliarId: null });

    // Camila (4) tiene una alergia cargada en datos_salud: no puede aparecer en ningún lado de la respuesta.
    const texto = JSON.stringify(copia).toLowerCase();
    for (const prohibido of ['alergia', 'penicilina', 'salud', 'observaciones', 'domicilio', 'dni', '50444444', 'calle falsa']) {
      expect(texto).not.toContain(prohibido);
    }
  });

  it('trae las formas de pago habilitadas y deja afuera las deshabilitadas (RN-11)', async () => {
    expect((await pedirCopia()).formasPago).toEqual([
      { id: 1, nombre: 'Efectivo' },
      { id: 2, nombre: 'Transferencia' },
    ]);
    await comoDueno((dueno) => dueno.query('update escuela_forma_pago set habilitada = false where escuela_id = 1 and forma_pago_id = 2'));
    try {
      expect((await pedirCopia()).formasPago).toEqual([{ id: 1, nombre: 'Efectivo' }]);
    } finally {
      await comoDueno((dueno) => dueno.query('update escuela_forma_pago set habilitada = true where escuela_id = 1 and forma_pago_id = 2'));
    }
  });

  it('la deuda sale por concepto con el saldo de las vistas, y solo lo que tiene saldo mayor que cero', async () => {
    const copia = await pedirCopia();
    const resumen = (nombre: string): string[] =>
      alumno(copia, nombre).deuda.map((d) => `${d.concepto} | ${d.descripcion} | ${d.saldo}`);

    // Tomás y Julia: la cuota de febrero está paga con el pago familiar; queda marzo con 10 % de descuento.
    // Tomás además está inscripto al torneo y no pagó nada.
    expect(resumen('Tomás')).toEqual(['cuotas | Cuota marzo 2027 | 27000.00', 'evento | Torneo de otoño | 15000.00']);
    expect(resumen('Julia')).toEqual(['cuotas | Cuota marzo 2027 | 27000.00']);
    // Bruno: febrero y su recargo están pagos; de marzo pagó 3.000 parciales.
    expect(resumen('Bruno')).toEqual(['cuotas | Cuota marzo 2027 | 27000.00']);
    // Camila: dos cuotas sin pagar y la inscripción al torneo, con 5.000 de seña.
    expect(resumen('Camila')).toEqual([
      'cuotas | Cuota febrero 2027 | 30000.00',
      'cuotas | Cuota marzo 2027 | 30000.00',
      'evento | Torneo de otoño | 10000.00',
    ]);
    // Mía: dos cuotas y un pedido de indumentaria.
    expect(resumen('Mía')).toEqual([
      'cuotas | Cuota febrero 2027 | 30000.00',
      'cuotas | Cuota marzo 2027 | 30000.00',
      'indumentaria | Camiseta talle 10 | 25000.00',
    ]);

    const referencias = copia.alumnos.flatMap((a) => a.deuda.map((d) => d.referenciaId));
    expect(new Set(referencias).size).toBe(referencias.length);
    expect(referencias.every((r) => /^(cuota|recargo|inscripcion|pedido)-\d+$/.test(r))).toBe(true);
  });

  it('una cuota pagada por completo sale de la deuda, y lo demás sigue', async () => {
    // Se registra un pago de la cuota de marzo de Tomás como lo haría el servidor y se lo imputa.
    await comoDueno(async (dueno) => {
      await dueno.query(
        `insert into operacion values ('0b0f6a52-7c3e-4c1d-9a51-0000000000a1', 1, 1, 27000, date '2027-03-12', timestamptz '2027-03-12 10:00-03', 2, null, false, 'confirmada')`,
      );
      const pago = await dueno.query<{ id: string }>(
        `insert into pago (escuela_id, operacion_id, numero_parte, alumno_id, concepto, importe, estado)
         values (1, '0b0f6a52-7c3e-4c1d-9a51-0000000000a1', 1, 1, 'cuotas', 27000, 'vigente') returning id`,
      );
      await dueno.query(
        `insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, cuota_id)
         select 1, $1, timestamptz '2027-03-12 10:00-03', 27000, 'vigente', c.id
         from cuota c join mes m on m.id = c.mes_id where c.alumno_id = 1 and m.mes = 3`,
        [pago.rows[0]?.id],
      );
    });
    expect(alumno(await pedirCopia(), 'Tomás').deuda.map((d) => d.concepto)).toEqual(['evento']);
  });

  it('la cantidad de consultas no crece con la cantidad de alumnos (ADR-015)', async () => {
    const consultasConAlumnos = async (): Promise<{ consultas: number; alumnos: number; conDeuda: number }> => {
      const { base: contada, consultas } = contarConsultas(baseDeDatos);
      const copia = await new SincronizacionService(contada, new RelojDeNegocio()).copiaDeLaEscuela(escuela2);
      return { consultas: consultas(), alumnos: copia.alumnos.length, conDeuda: copia.alumnos.filter((a) => a.deuda.length > 0).length };
    };

    const pocos = await consultasConAlumnos();
    await agregarAlumnosAEscuela2(4, 60);
    const muchos = await consultasConAlumnos();
    console.info(`[CONSULTAS] ${pocos.alumnos} alumnos: ${pocos.consultas} consultas | ${muchos.alumnos} alumnos: ${muchos.consultas} consultas`);

    expect(pocos).toMatchObject({ alumnos: 3, conDeuda: 3 });
    expect(muchos).toMatchObject({ alumnos: 63, conDeuda: 63 });
    expect(muchos.consultas).toBe(pocos.consultas);
    expect(muchos.consultas).toBe(4); // escuela, alumnos, deuda y formas de pago (el set_config de enEscuela no pasa por acá)
  });

  it('la copia de la escuela 2 no muestra nada de la escuela 1', async () => {
    const copia = await new SincronizacionService(baseDeDatos, new RelojDeNegocio()).copiaDeLaEscuela(escuela2);
    expect(copia.escuela.codigo).toBe('escuela-dos');
    expect(copia.formasPago).toEqual([{ id: 1, nombre: 'Efectivo' }]);
    expect(copia.alumnos.every((a) => a.apellido.startsWith('Dos'))).toBe(true);
  });

  it('en producción responde 401 mientras no haya inicio de sesión', async () => {
    const respuesta = await request(appProduccion.getHttpServer()).get('/api/v1/copia-escuela');
    expect(respuesta.status).toBe(401);
  });
});
