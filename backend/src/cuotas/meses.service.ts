import { Injectable } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { centavos } from '../comun/campos.js';
import { ConflictoError, esRepetido, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { Prisma } from '../generado/prisma/client.js';
import { controlarCondiciones, diaSiguiente, proponerCondiciones } from './condiciones-del-mes.js';
import type { Apertura, Mes, Meses } from './cuotas.esquemas.js';
import { MontosService } from './montos.service.js';

/** Abrir el mes recorre a todos los alumnos: tiene más tiempo que las demás operaciones (la medición está en el modelo de datos). */
const LIMITE_DE_LA_APERTURA = 30_000;

const aFecha = (fecha: Date): string => fecha.toISOString().slice(0, 10);
const enPartes = (periodo: string): { anio: number; mes: number } => ({ anio: Number(periodo.slice(0, 4)), mes: Number(periodo.slice(5)) });
const aPeriodo = (anio: number, mes: number): string => `${anio}-${String(mes).padStart(2, '0')}`;

/** Los meses de la escuela y su apertura, que genera las cuotas (CU-10). Las cuotas nunca se generan solas (RN-03). */
@Injectable()
export class MesesService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
    private readonly montos: MontosService,
  ) {}

  /** Los doce meses del año, también los que nunca se abrieron. */
  listar(contexto: ContextoDeEscuela, anio?: number): Promise<Meses> {
    const mesEnCurso = this.mesEnCurso();
    const elegido = anio ?? enPartes(mesEnCurso).anio;
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const filas = await tx.mes.findMany({ where: { anio: elegido } });
      const meses = Array.from({ length: 12 }, (_, i) => {
        const fila = filas.find(({ mes }) => mes === i + 1);
        const periodo = aPeriodo(elegido, i + 1);
        const estado = (fila?.estado ?? 'sin_abrir') as Mes['estado'];
        const abierto = estado === 'abierto' ? fila : undefined;
        return {
          periodo,
          estado,
          puedeAbrirse: this.puedeAbrirse(periodo, estado),
          monto: abierto?.monto?.toFixed(2) ?? null,
          fechaVencimiento: abierto?.fecha_vencimiento ? aFecha(abierto.fecha_vencimiento) : null,
        };
      });
      return { anio: elegido, mesEnCurso, meses };
    });
  }

  consultar(contexto: ContextoDeEscuela, periodo: string): Promise<Mes> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leer(tx, contexto.escuelaId, periodo));
  }

  /**
   * Abre el mes en curso, genera la cuota de cada alumno activo y le descuenta su saldo a favor: todo o nada.
   * Si el pedido se repite, o dos administradores abren a la vez, vale el primero (RN-03).
   */
  async abrir(contexto: ContextoDeEscuela, periodo: string, apertura: Apertura): Promise<Mes> {
    if (periodo !== this.mesEnCurso()) throw new ReglaDeNegocioError('RN-03', 'Solo se puede abrir el mes en curso.');
    const recargos = controlarCondiciones(periodo, apertura, this.reloj.hoy());
    return this.baseDeDatos
      .enEscuela(
        contexto,
        async (tx) => {
          const mesId = await this.fijarCondiciones(tx, contexto, periodo, apertura);
          await tx.mes_recargo.deleteMany({ where: { mes_id: mesId } });
          await tx.mes_recargo.createMany({
            data: recargos.map(({ porcentaje, fechaAplicacion }, i) => ({
              mes_id: mesId,
              escalon: i + 1,
              escuela_id: contexto.escuelaId,
              porcentaje,
              fecha_aplicacion: new Date(fechaAplicacion),
            })),
          });
          await this.controlarMonto(tx, contexto, apertura);
          await this.generarCuotas(tx, contexto.escuelaId, mesId);
          await this.descontarSaldosAFavor(tx, contexto.escuelaId, mesId);
          const mes = await this.leer(tx, contexto.escuelaId, periodo);
          await this.auditoria.registrar(tx, contexto, {
            entidad: 'mes',
            entidadId: mesId,
            accion: 'abrir_mes',
            detalle: { periodo, monto: apertura.monto, fechaVencimiento: apertura.fechaVencimiento, recargos: recargos.map((r) => ({ ...r })), descuentoHermanos: mes.descuentoHermanos, ...mes.resumen },
          });
          return mes;
        },
        LIMITE_DE_LA_APERTURA,
      )
      .catch((error: unknown) => {
        if (esRepetido(error)) throw new ReglaDeNegocioError('RN-02', 'Ya hay un monto que rige desde hoy. Abrí el mes sin registrarlo como nuevo, o cargalo con otra fecha en Meses y monto.');
        throw error;
      });
  }

  /** Crea el mes, o vuelve a abrir uno anulado. Si otra apertura está en curso, espera a que termine y se rechaza. */
  private async fijarCondiciones(tx: Transaccion, { escuelaId, usuarioId }: ContextoDeEscuela, periodo: string, { monto, fechaVencimiento }: Apertura): Promise<bigint> {
    const { anio, mes } = enPartes(periodo);
    const [fila] = await tx.$queryRaw<{ id: bigint }[]>`
      insert into mes (escuela_id, anio, mes, estado, monto, fecha_vencimiento, abierto_por, abierto_en)
      values (${escuelaId}, ${anio}::smallint, ${mes}::smallint, 'abierto', ${monto}::numeric, ${fechaVencimiento}::date, ${usuarioId}, ${this.reloj.ahora()})
      on conflict (escuela_id, anio, mes) do update
        set estado = excluded.estado, monto = excluded.monto, fecha_vencimiento = excluded.fecha_vencimiento,
            abierto_por = excluded.abierto_por, abierto_en = excluded.abierto_en
        where mes.estado = 'anulado'
      returning id`;
    if (fila) return fila.id;
    const { estado } = await tx.mes.findUniqueOrThrow({ where: { escuela_id_anio_mes: { escuela_id: escuelaId, anio, mes } } });
    throw new ConflictoError(estado === 'sin_cobro' ? 'El mes está marcado como sin cobro.' : 'El mes ya está abierto. Las cuotas se generaron una sola vez.');
  }

  /**
   * RN-02: el monto de un mes puede ser distinto del de la escuela; solo pasa a ser el de la escuela si se pide.
   * Si el de la escuela cambió después de mostrar la propuesta, no se abre con un valor viejo.
   */
  private async controlarMonto(tx: Transaccion, contexto: ContextoDeEscuela, { monto, montoPropuesto, esMontoNuevo }: Apertura): Promise<void> {
    const hoy = this.reloj.hoy();
    const vigente = await this.montos.vigente(tx, hoy);
    if ((vigente && centavos(vigente)) !== (montoPropuesto && centavos(montoPropuesto))) throw new ConflictoError('El monto de la escuela cambió mientras tanto. Revisá los valores de nuevo.');
    if (!esMontoNuevo && vigente === null) throw new ReglaDeNegocioError('RN-01', 'La escuela todavía no tiene un monto de cuota. Registralo como el monto de la escuela.');
    if (esMontoNuevo && (vigente === null || centavos(vigente) !== centavos(monto))) await this.montos.crear(tx, contexto, { monto, fechaDesde: hoy });
  }

  /**
   * Una cuota por alumno activo, con el descuento de los que tienen un hermano activo (RN-06, RN-31). Los alumnos quedan
   * tomados, en orden de id: una baja o un alta simultáneas esperan a que termine la apertura. Antes se toma la escuela, como
   * hacen los cambios de grupo familiar (`tomarGrupos`): si no, cada uno podría quedar esperando al otro.
   */
  private async generarCuotas(tx: Transaccion, escuelaId: bigint, mesId: bigint): Promise<void> {
    await tx.$queryRaw`select 1 as ok from escuela where id = ${escuelaId} for no key update`;
    await tx.$queryRaw`select count(*)::int as tomados from (select id from alumno where escuela_id = ${escuelaId} order by id for no key update) a`;
    await tx.$executeRaw`
      with ${activos(escuelaId)}
      insert into cuota (escuela_id, mes_id, alumno_id, generada_en, monto, descuento, estado)
      select m.escuela_id, m.id, a.id, m.abierto_en, m.monto, case when a.con_hermanos then c.descuento_hermanos else 0 end, 'vigente'
      from mes m
      join configuracion c on c.escuela_id = m.escuela_id
      cross join activos a
      where m.escuela_id = ${escuelaId} and m.id = ${mesId}`;
  }

  /**
   * Reparte los saldos a favor de los alumnos del mes entre lo que deben de cuotas, de lo más viejo a lo más nuevo
   * (RN-14, RN-15). Cada pago y cada deuda ocupan un tramo de una misma recta; donde se cruzan, hay una imputación.
   */
  private async descontarSaldosAFavor(tx: Transaccion, escuelaId: bigint, mesId: bigint): Promise<void> {
    await tx.$executeRaw`
      with del_mes as materialized (
        select alumno_id from cuota where escuela_id = ${escuelaId} and mes_id = ${mesId} and estado = 'vigente'
      ), saldos as materialized (
        select s.alumno_id, s.pago_id, s.saldo, sum(s.saldo) over (partition by s.alumno_id order by s.pago_id) as hasta
        from v_saldo_a_favor s
        where s.escuela_id = ${escuelaId} and s.saldo > 0 and s.alumno_id in (select alumno_id from del_mes)
      ), deudas as (
        select d.alumno_id, d.saldo, case when d.tipo = 'cuota' then d.deuda_id end as cuota_id, r.id as recargo_id,
               sum(d.saldo) over (partition by d.alumno_id order by m.anio, m.mes, coalesce(r.escalon, 0), d.deuda_id) as hasta
        from v_deuda d
        left join recargo r on d.tipo = 'recargo' and r.escuela_id = d.escuela_id and r.id = d.deuda_id
        join cuota c on c.escuela_id = d.escuela_id and c.id = coalesce(r.cuota_id, d.deuda_id)
        join mes m on m.escuela_id = c.escuela_id and m.id = c.mes_id
        where d.escuela_id = ${escuelaId} and d.concepto = 'cuotas' and d.saldo > 0 and d.alumno_id in (select alumno_id from saldos)
      )
      insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, cuota_id, recargo_id)
      select ${escuelaId}, s.pago_id, (select abierto_en from mes where id = ${mesId}),
             least(s.hasta, d.hasta) - greatest(s.hasta - s.saldo, d.hasta - d.saldo), 'vigente', d.cuota_id, d.recargo_id
      from saldos s
      join deudas d on d.alumno_id = s.alumno_id and least(s.hasta, d.hasta) > greatest(s.hasta - s.saldo, d.hasta - d.saldo)
      order by s.pago_id, d.hasta`;
  }

  private async leer(tx: Transaccion, escuelaId: bigint, periodo: string): Promise<Mes> {
    const { anio, mes } = enPartes(periodo);
    const fila = await tx.mes.findUnique({
      where: { escuela_id_anio_mes: { escuela_id: escuelaId, anio, mes } },
      include: { usuario_mes_abierto_porTousuario: { select: { nombre: true, apellido: true, mail: true } }, mes_recargo: { orderBy: { escalon: 'asc' } } },
    });
    const configuracion = await tx.configuracion.findUniqueOrThrow({
      where: { escuela_id: escuelaId },
      include: { configuracion_recargo: { orderBy: { escalon: 'asc' } } },
    });
    const estado = (fila?.estado ?? 'sin_abrir') as Mes['estado'];
    const comun = { periodo, estado, puedeAbrirse: this.puedeAbrirse(periodo, estado), descuentoHermanos: configuracion.descuento_hermanos.toNumber(), abiertoEn: null, abiertoPor: null };

    if (estado === 'sin_cobro') return { ...comun, monto: null, fechaVencimiento: null, recargos: [], resumen: { cuotas: 0, conDescuento: 0, conSaldoAFavor: 0 } };

    if (estado === 'abierto' && fila?.monto && fila.fecha_vencimiento && fila.abierto_en) {
      const vencimiento = aFecha(fila.fecha_vencimiento);
      const quien = fila.usuario_mes_abierto_porTousuario;
      const { descuento, ...resumen } = await this.resumirAbierto(tx, escuelaId, fila.id);
      return {
        ...comun,
        monto: fila.monto.toFixed(2),
        fechaVencimiento: vencimiento,
        recargos: fila.mes_recargo.map(({ porcentaje, fecha_aplicacion }) => ({
          porcentaje: porcentaje.toNumber(),
          alVencer: aFecha(fecha_aplicacion) === diaSiguiente(vencimiento),
          fechaAplicacion: aFecha(fecha_aplicacion),
        })),
        // El que se aplicó, que puede ser distinto del que la escuela tiene ahora.
        descuentoHermanos: descuento ?? comun.descuentoHermanos,
        abiertoEn: fila.abierto_en.toISOString(),
        abiertoPor: [quien?.nombre, quien?.apellido].filter(Boolean).join(' ') || (quien?.mail ?? null),
        resumen,
      };
    }

    const reglas = {
      diaVencimiento: configuracion.dia_vencimiento,
      recargos: configuracion.configuracion_recargo.map(({ porcentaje, dia }) => ({ porcentaje: porcentaje.toNumber(), dia })),
    };
    return {
      ...comun,
      monto: await this.montos.vigente(tx, this.reloj.hoy()),
      ...proponerCondiciones(periodo, reglas, this.reloj.hoy()),
      resumen: await this.resumirSinAbrir(tx, escuelaId),
    };
  }

  private async resumirAbierto(tx: Transaccion, escuelaId: bigint, mesId: bigint): Promise<Mes['resumen'] & { descuento: number | null }> {
    const [resumen] = await tx.$queryRaw<(Mes['resumen'] & { descuento: number | null })[]>`
      select count(*)::int as cuotas,
             (count(*) filter (where c.descuento > 0))::int as "conDescuento",
             (max(c.descuento) filter (where c.descuento > 0))::float8 as descuento,
             (count(*) filter (where exists (
               select 1 from imputacion i
               where i.escuela_id = c.escuela_id and i.cuota_id = c.id and i.estado = 'vigente' and i.imputada_en = c.generada_en)))::int as "conSaldoAFavor"
      from cuota c where c.escuela_id = ${escuelaId} and c.mes_id = ${mesId} and c.estado = 'vigente'`;
    return resumen ?? { cuotas: 0, conDescuento: 0, conSaldoAFavor: 0, descuento: null };
  }

  private async resumirSinAbrir(tx: Transaccion, escuelaId: bigint): Promise<Mes['resumen']> {
    const [resumen] = await tx.$queryRaw<Mes['resumen'][]>`
      with ${activos(escuelaId)}, con_saldo as (
        select distinct alumno_id from v_saldo_a_favor where escuela_id = ${escuelaId} and saldo > 0
      )
      select count(*)::int as cuotas,
             (count(*) filter (where a.con_hermanos and c.descuento_hermanos > 0))::int as "conDescuento",
             count(s.alumno_id)::int as "conSaldoAFavor"
      from activos a
      join configuracion c on c.escuela_id = ${escuelaId}
      left join con_saldo s on s.alumno_id = a.id`;
    return resumen ?? { cuotas: 0, conDescuento: 0, conSaldoAFavor: 0 };
  }

  private mesEnCurso(): string {
    return this.reloj.hoy().slice(0, 7);
  }

  private puedeAbrirse(periodo: string, estado: Mes['estado']): boolean {
    return periodo === this.mesEnCurso() && (estado === 'sin_abrir' || estado === 'anulado');
  }
}

/** Los alumnos activos, y cuáles tienen al menos un hermano activo en la escuela (RN-06, RN-31). */
const activos = (escuelaId: bigint): Prisma.Sql => Prisma.sql`activos as (
        select a.id, a.grupo_familiar_id is not null and count(*) over (partition by a.grupo_familiar_id) > 1 as con_hermanos
        from alumno a
        join permanencia p on p.escuela_id = a.escuela_id and p.alumno_id = a.id and p.fecha_baja is null
        where a.escuela_id = ${escuelaId}
      )`;
