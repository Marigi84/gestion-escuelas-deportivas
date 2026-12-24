import { randomUUID } from 'node:crypto';
import { cpus } from 'node:os';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { AuditoriaService } from '../../src/auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela } from '../../src/comun/base-de-datos.js';
import { CONFIGURACION } from '../../src/comun/configuracion.js';
import { ConflictoError } from '../../src/comun/errores.js';
import { RelojDeNegocio } from '../../src/comun/reloj-de-negocio.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import {
  type DatosDePago,
  esquemaDeOperacionRegistrada,
  type OperacionRegistrada,
} from '../../src/pagos/pagos.esquemas.js';
import { PagosService } from '../../src/pagos/pagos.service.js';
import { type BaseDePrueba, levantarBase } from './base-de-prueba.js';
import { encabezadosCsrf } from './csrf-de-prueba.js';

// PRUEBA DE CONCEPTO de pagos simultáneos (issue #40): ADR-009, RNF-13 y RNF-15.
// Escuela 1 de los datos ficticios (V100); el usuario 2 es su administrador.
const ESCUELA_1: ContextoDeEscuela = { escuelaId: 1n, usuarioId: 2n };

interface Medicion {
  totalMs: number;
  promedioMs: number;
  p95Ms: number;
  maximoMs: number;
}

describe('Pagos simultáneos (ADR-009, RNF-13, RNF-15)', () => {
  let base: BaseDePrueba;
  let baseDeDatos: BaseDeDatos; // grupo de conexiones por defecto (10)
  let servicio: PagosService;
  let alumnosEscuela1: bigint[];
  let escuela2: ContextoDeEscuela;
  let alumnosEscuela2: bigint[];

  const crearServicio = (tamanoDelGrupo?: number): { baseDeDatos: BaseDeDatos; servicio: PagosService } => {
    const bd = new BaseDeDatos({ entorno: 'prueba', urlBaseDeDatos: base.urlApp }, tamanoDelGrupo);
    const reloj = new RelojDeNegocio();
    return { baseDeDatos: bd, servicio: new PagosService(bd, reloj, new AuditoriaService(reloj)) };
  };

  const datos = (alumnoId: bigint, importe = '20000.00', operacionId: string = randomUUID()): DatosDePago => ({
    operacionId,
    formaPagoId: 1,
    fechaPago: '2027-03-10',
    importe,
    descripcion: 'Pago de prueba',
    sinConexion: false,
    partes: [{ alumnoId, concepto: 'cuotas', importe }],
  });

  const ultimoNumero = (contexto: ContextoDeEscuela): Promise<number> =>
    baseDeDatos.enEscuela(contexto, async (tx) => {
      const fila = await tx.numerador_recibo.findUniqueOrThrow({ where: { escuela_id: contexto.escuelaId } });
      return fila.ultimo_numero;
    });

  const numerosDeRecibos = (contexto: ContextoDeEscuela, mayoresQue: number): Promise<number[]> =>
    baseDeDatos.enEscuela(contexto, async (tx) => {
      const recibos = await tx.recibo.findMany({
        where: { numero: { gt: mayoresQue } },
        orderBy: { numero: 'asc' },
      });
      return recibos.map((recibo) => recibo.numero);
    });

  const contar = (contexto: ContextoDeEscuela, operacionId: string): Promise<{ operaciones: number; pagos: number; recibos: number }> =>
    baseDeDatos.enEscuela(contexto, async (tx) => ({
      operaciones: await tx.operacion.count({ where: { id: operacionId } }),
      pagos: await tx.pago.count({ where: { operacion_id: operacionId } }),
      recibos: await tx.recibo.count({ where: { pago: { operacion_id: operacionId } } }),
    }));

  const sinHuecos = (desde: number, cantidad: number): number[] => Array.from({ length: cantidad }, (_, i) => desde + i);

  /** Lanza todos los pagos a la vez y mide cada uno desde que sale hasta que responde. */
  async function lanzarEnParalelo(
    servicioAUsar: PagosService,
    pedidos: { contexto: ContextoDeEscuela; datos: DatosDePago }[],
  ): Promise<{ resultados: OperacionRegistrada[]; medicion: Medicion }> {
    const duraciones: number[] = [];
    const inicio = performance.now();
    const resultados = await Promise.all(
      pedidos.map(async ({ contexto, datos: pedido }) => {
        const desde = performance.now();
        const resultado = await servicioAUsar.registrar(contexto, pedido);
        duraciones.push(performance.now() - desde);
        return resultado;
      }),
    );
    const totalMs = performance.now() - inicio;
    const ordenadas = [...duraciones].sort((a, b) => a - b);
    const redondear = (n: number): number => Math.round(n * 10) / 10;
    return {
      resultados,
      medicion: {
        totalMs: redondear(totalMs),
        promedioMs: redondear(duraciones.reduce((a, b) => a + b, 0) / duraciones.length),
        p95Ms: redondear(ordenadas[Math.ceil(0.95 * ordenadas.length) - 1] ?? 0),
        maximoMs: redondear(ordenadas.at(-1) ?? 0),
      },
    };
  }

  const informar = (titulo: string, cantidad: number, m: Medicion): void =>
    console.info(
      `[TIEMPOS] ${titulo}: ${cantidad} pagos | total ${m.totalMs} ms | promedio ${m.promedioMs} ms | p95 ${m.p95Ms} ms | máximo ${m.maximoMs} ms | núcleos ${cpus().length}`,
    );

  beforeAll(async () => {
    base = await levantarBase();
    ({ baseDeDatos, servicio } = crearServicio());
    alumnosEscuela1 = await baseDeDatos.enEscuela(ESCUELA_1, async (tx) =>
      (await tx.alumno.findMany({ orderBy: { id: 'asc' } })).map((alumno) => alumno.id),
    );

    // Segunda escuela, creada como dueño (la aplicación no puede crear escuelas).
    const dueno = new Client({ connectionString: base.urlDueno });
    await dueno.connect();
    try {
      const { rows } = await dueno.query<{ id: string }>(
        `insert into escuela (nombre, codigo, estado, fecha_alta)
         values ('Escuela Deportiva Dos', 'escuela-dos', 'activa', date '2027-01-05') returning id`,
      );
      const id = rows[0]?.id ?? '';
      await dueno.query('insert into escuela_forma_pago values ($1, 1), ($1, 2)', [id]);
      await dueno.query('insert into numerador_recibo values ($1, 0)', [id]);
      await dueno.query('insert into usuario_escuela values (2, $1, $2, $3::date)', [id, 'activo', '2027-01-05']);
      for (let i = 1; i <= 3; i++) {
        await dueno.query(
          `insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio)
           values ($1, $2, 'Alumno', $3, date '2015-05-05', 'Calle Falsa 123')`,
          [id, `3000000${i}`, `Dos${i}`],
        );
      }
      escuela2 = { escuelaId: BigInt(id), usuarioId: 2n };
    } finally {
      await dueno.end();
    }
    alumnosEscuela2 = await baseDeDatos.enEscuela(escuela2, async (tx) =>
      (await tx.alumno.findMany({ orderBy: { id: 'asc' } })).map((alumno) => alumno.id),
    );
  });

  afterAll(async () => {
    await baseDeDatos?.$disconnect();
    await base?.contenedor.stop();
  });

  const cincuentaPedidos = (): { contexto: ContextoDeEscuela; datos: DatosDePago }[] =>
    Array.from({ length: 50 }, (_, i) => ({
      contexto: ESCUELA_1,
      datos: datos(alumnosEscuela1[i % alumnosEscuela1.length] ?? 1n, `${10000 + i}.00`),
    }));

  async function verificarCincuenta(servicioAUsar: PagosService, titulo: string): Promise<void> {
    const antes = await ultimoNumero(ESCUELA_1);
    const pedidos = cincuentaPedidos();
    const auditoriaAntes = await baseDeDatos.enEscuela(ESCUELA_1, (tx) => tx.auditoria.count({ where: { accion: 'registrar_pago' } }));
    const operacionesAntes = await baseDeDatos.enEscuela(ESCUELA_1, (tx) => tx.operacion.count());

    const { resultados, medicion } = await lanzarEnParalelo(servicioAUsar, pedidos);
    informar(titulo, 50, medicion);

    expect(resultados.every((r) => !r.repetida)).toBe(true);
    const numeros = resultados.flatMap((r) => r.pagos.map((p) => p.recibo?.numero ?? -1)).sort((a, b) => a - b);
    expect(numeros).toEqual(sinHuecos(antes + 1, 50));
    expect(await numerosDeRecibos(ESCUELA_1, antes)).toEqual(sinHuecos(antes + 1, 50));
    expect(await ultimoNumero(ESCUELA_1)).toBe(antes + 50);
    expect(await baseDeDatos.enEscuela(ESCUELA_1, (tx) => tx.operacion.count())).toBe(operacionesAntes + 50);
    expect(await baseDeDatos.enEscuela(ESCUELA_1, (tx) => tx.auditoria.count({ where: { accion: 'registrar_pago' } }))).toBe(auditoriaAntes + 50);
  }

  it('1. 50 pagos a la vez de la misma escuela: recibos consecutivos, sin repetidos ni saltos', async () => {
    await verificarCincuenta(servicio, 'Caso 1, grupo de 10 conexiones');
  });

  it('2. lo mismo con un grupo chico de 5 conexiones', async () => {
    const chico = crearServicio(5);
    try {
      await verificarCincuenta(chico.servicio, 'Caso 2, grupo de 5 conexiones');
    } finally {
      await chico.baseDeDatos.$disconnect();
    }
  });

  it.each([2, 10])('3. el mismo operacionId enviado %i veces a la vez registra una sola operación', async (veces) => {
    const antes = await ultimoNumero(ESCUELA_1);
    const operacionId = randomUUID();
    const pedido = datos(alumnosEscuela1[0] ?? 1n, '15000.00', operacionId);

    const { resultados, medicion } = await lanzarEnParalelo(
      servicio,
      Array.from({ length: veces }, () => ({ contexto: ESCUELA_1, datos: pedido })),
    );
    informar(`Caso 3, mismo uuid x${veces}`, veces, medicion);

    expect(resultados.filter((r) => !r.repetida)).toHaveLength(1);
    expect(resultados.filter((r) => r.repetida)).toHaveLength(veces - 1);
    expect(new Set(resultados.map((r) => r.operacion.id))).toEqual(new Set([operacionId]));
    expect(new Set(resultados.map((r) => r.pagos[0]?.recibo?.numero))).toEqual(new Set([antes + 1]));
    expect(await contar(ESCUELA_1, operacionId)).toEqual({ operaciones: 1, pagos: 1, recibos: 1 });
    expect(await ultimoNumero(ESCUELA_1)).toBe(antes + 1);
    const auditorias = await baseDeDatos.enEscuela(ESCUELA_1, (tx) => tx.auditoria.count({ where: { entidad_id: operacionId } }));
    expect(auditorias).toBe(1);
  });

  it('4. un reenvío posterior devuelve la operación existente y no consume número', async () => {
    const pedido = datos(alumnosEscuela1[1] ?? 1n);
    const primera = await servicio.registrar(ESCUELA_1, pedido);
    const despues = await ultimoNumero(ESCUELA_1);
    const segunda = await servicio.registrar(ESCUELA_1, pedido);

    expect(primera.repetida).toBe(false);
    expect(segunda.repetida).toBe(true);
    expect(segunda.operacion).toEqual(primera.operacion);
    expect(segunda.pagos).toEqual(primera.pagos);
    expect(await ultimoNumero(ESCUELA_1)).toBe(despues);
  });

  it('5. si la transacción falla después de numerar, no queda nada y el número no se consume (PR-CU15-12)', async () => {
    const antes = await ultimoNumero(ESCUELA_1);
    const fallida = datos(alumnosEscuela1[0] ?? 1n, '30000.00');
    fallida.partes = [
      { alumnoId: alumnosEscuela1[0] ?? 1n, concepto: 'cuotas', importe: '18000.00' },
      { alumnoId: alumnosEscuela1[1] ?? 1n, concepto: 'cuotas', importe: '12000.00' },
    ];
    await expect(
      servicio.registrar(ESCUELA_1, fallida, async (tx) => {
        // Los recibos ya se emitieron y el numerador ya avanzó dentro de esta transacción.
        const dentro = await tx.numerador_recibo.findUniqueOrThrow({ where: { escuela_id: 1n } });
        expect(dentro.ultimo_numero).toBe(antes + 2);
        throw new Error('falla a propósito después de emitir los recibos');
      }),
    ).rejects.toThrow('falla a propósito');

    expect(await contar(ESCUELA_1, fallida.operacionId)).toEqual({ operaciones: 0, pagos: 0, recibos: 0 });
    expect(await ultimoNumero(ESCUELA_1)).toBe(antes);
    const auditorias = await baseDeDatos.enEscuela(ESCUELA_1, (tx) => tx.auditoria.count({ where: { entidad_id: fallida.operacionId } }));
    expect(auditorias).toBe(0);

    const correcto = await servicio.registrar(ESCUELA_1, datos(alumnosEscuela1[2] ?? 1n));
    expect(correcto.pagos[0]?.recibo?.numero).toBe(antes + 1);
  });

  it('6. dos escuelas a la vez: cada una tiene su propia numeración, sin mezclarse', async () => {
    const antes1 = await ultimoNumero(ESCUELA_1);
    const pedidos = Array.from({ length: 25 }, (_, i) => [
      { contexto: ESCUELA_1, datos: datos(alumnosEscuela1[i % alumnosEscuela1.length] ?? 1n) },
      { contexto: escuela2, datos: datos(alumnosEscuela2[i % alumnosEscuela2.length] ?? 1n) },
    ]).flat();

    const { resultados, medicion } = await lanzarEnParalelo(servicio, pedidos);
    informar('Caso 6, dos escuelas', 50, medicion);

    expect(resultados.every((r) => !r.repetida)).toBe(true);
    expect(await numerosDeRecibos(ESCUELA_1, antes1)).toEqual(sinHuecos(antes1 + 1, 25));
    expect(await numerosDeRecibos(escuela2, 0)).toEqual(sinHuecos(1, 25));
    expect(await ultimoNumero(ESCUELA_1)).toBe(antes1 + 25);
    expect(await ultimoNumero(escuela2)).toBe(25);
  });

  it('7. un operacionId de otra escuela responde conflicto y no crea nada', async () => {
    const operacionId = randomUUID();
    await servicio.registrar(ESCUELA_1, datos(alumnosEscuela1[0] ?? 1n, '20000.00', operacionId));
    const antes2 = await ultimoNumero(escuela2);
    const operacionesAntes2 = await baseDeDatos.enEscuela(escuela2, (tx) => tx.operacion.count());

    await expect(
      servicio.registrar(escuela2, datos(alumnosEscuela2[0] ?? 1n, '20000.00', operacionId)),
    ).rejects.toBeInstanceOf(ConflictoError);

    expect(await contar(escuela2, operacionId)).toEqual({ operaciones: 0, pagos: 0, recibos: 0 });
    expect(await baseDeDatos.enEscuela(escuela2, (tx) => tx.operacion.count())).toBe(operacionesAntes2);
    expect(await ultimoNumero(escuela2)).toBe(antes2);
    expect(await contar(ESCUELA_1, operacionId)).toEqual({ operaciones: 1, pagos: 1, recibos: 1 });
  });

  it('una forma de pago que la escuela no tiene habilitada responde RN-11 y no crea nada', async () => {
    const pedido = { ...datos(alumnosEscuela1[0] ?? 1n), formaPagoId: 99 };
    await expect(servicio.registrar(ESCUELA_1, pedido)).rejects.toMatchObject({ codigo: 'RN-11' });
    expect(await contar(ESCUELA_1, pedido.operacionId)).toEqual({ operaciones: 0, pagos: 0, recibos: 0 });
  });

  it('las partes que no suman el importe responden RN-16', async () => {
    const pedido = datos(alumnosEscuela1[0] ?? 1n, '20000.00');
    pedido.partes = [{ alumnoId: alumnosEscuela1[0] ?? 1n, concepto: 'cuotas', importe: '19999.99' }];
    await expect(servicio.registrar(ESCUELA_1, pedido)).rejects.toMatchObject({ codigo: 'RN-16' });
    expect(await contar(ESCUELA_1, pedido.operacionId)).toEqual({ operaciones: 0, pagos: 0, recibos: 0 });
  });

  describe('8. por HTTP: POST /api/v1/pagos', () => {
    let app: INestApplication<App>;
    let appProduccion: INestApplication<App>;

    const cuerpo = (alumnoId: bigint, operacionId: string = randomUUID()): Record<string, unknown> => ({
      operacionId,
      formaPagoId: 2,
      fechaPago: '2027-03-10',
      importe: '30000.00',
      descripcion: 'Transferencia de prueba',
      sinConexion: true,
      partes: [
        { alumnoId: alumnoId.toString(), concepto: 'cuotas', importe: '18000.00' },
        { alumnoId: alumnoId.toString(), concepto: 'evento', importe: '12000.00' },
      ],
    });

    beforeAll(async () => {
      process.env.ENTORNO = 'prueba';
      process.env.DATABASE_URL = base.urlApp;
      const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
      app = modulo.createNestApplication({ logger: false });
      configurarAplicacion(app);
      await app.init();

      const moduloProduccion = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(CONFIGURACION)
        .useValue({ entorno: 'produccion', urlBaseDeDatos: base.urlApp })
        .compile();
      appProduccion = moduloProduccion.createNestApplication({ logger: false });
      configurarAplicacion(appProduccion);
      await appProduccion.init();
    });

    afterAll(async () => {
      await app?.close();
      await appProduccion?.close();
    });

    const registrar = async (pedido: object, destino = app): Promise<request.Response> =>
      request(destino.getHttpServer()).post('/api/v1/pagos').set(await encabezadosCsrf(destino)).send(pedido);

    it('responde 201 la primera vez y 200 al reenviar, con la misma operación', async () => {
      const pedido = cuerpo(alumnosEscuela1[0] ?? 1n);
      const primera = await registrar(pedido);
      expect(primera.status).toBe(201);
      expect(primera.body).toMatchObject({ repetida: false, operacion: { id: pedido.operacionId, importe: '30000.00' } });
      // La respuesta es la que promete el contrato: ni le falta ni le sobra ningún campo.
      expect(esquemaDeOperacionRegistrada.parse(primera.body)).toEqual(primera.body);
      const numeros = (primera.body as OperacionRegistrada).pagos.map((p) => p.recibo?.numero ?? 0);
      expect(numeros[1]).toBe((numeros[0] ?? 0) + 1);

      const segunda = await registrar(pedido);
      expect(segunda.status).toBe(200);
      expect(segunda.body).toMatchObject({ repetida: true });
      expect((segunda.body as OperacionRegistrada).pagos).toEqual((primera.body as OperacionRegistrada).pagos);
    });

    it('responde 422 con el código RN-16 si las partes no suman el importe', async () => {
      const pedido = { ...cuerpo(alumnosEscuela1[0] ?? 1n), importe: '31000.00' };
      const respuesta = await registrar(pedido);
      expect(respuesta.status).toBe(422);
      expect(respuesta.headers['content-type']).toMatch(/^application\/problem\+json/);
      expect(respuesta.body).toMatchObject({ codigo: 'RN-16' });
    });

    it('responde 400 si el pedido no es válido', async () => {
      const respuesta = await registrar({ operacionId: 'no-es-uuid' });
      expect(respuesta.status).toBe(400);
      expect(respuesta.body).toMatchObject({ detail: expect.stringContaining('operacionId: operacionId tiene que ser un uuid.') as string });
    });

    it('sin el token CSRF responde 403 y no registra el pago; con el token, el mismo pago entra', async () => {
      const pedido = cuerpo(alumnosEscuela1[0] ?? 1n);
      const sinToken = await request(app.getHttpServer()).post('/api/v1/pagos').send(pedido);
      expect(sinToken.status).toBe(403);
      expect(sinToken.body).toMatchObject({ codigo: 'CSRF' });

      const conToken = await registrar(pedido);
      expect(conToken.status).toBe(201);
      expect(conToken.body).toMatchObject({ repetida: false });
    });

    it('en producción responde 401 mientras no haya inicio de sesión', async () => {
      const respuesta = await registrar(cuerpo(alumnosEscuela1[0] ?? 1n), appProduccion);
      expect(respuesta.status).toBe(401);
    });
  });
});
