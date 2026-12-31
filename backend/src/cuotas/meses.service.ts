import { Injectable } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { centavos } from '../comun/campos.js';
import { ConflictoError, esRepetido, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { Prisma } from '../generado/prisma/client.js';
import { controlarCondiciones, diaSiguiente, proponerCondiciones } from './condiciones-del-mes.js';
import { activos } from './hermanos.js';
import type { Apertura, Mes, Meses } from './cuotas.esquemas.js';
import { ImputacionesService } from './imputaciones.service.js';
import { MontosService } from './montos.service.js';

/** Abrir el mes recorre a todos los alumnos: tiene más tiempo que las demás operaciones (la medición está en el modelo de datos). */
const LIMITE_DE_LA_APERTURA = 30_000;

const aFecha = (fecha: Date): string => fecha.toISOString().slice(0, 10);
const enPartes = (periodo: string): { anio: number; mes: number } => ({ anio: Number(periodo.slice(0, 4)), mes: Number(periodo.slice(5)) });
const aPeriodo = (anio: number, mes: number): string => `${anio}-${String(mes).padStart(2, '0')}`;

const QUIEN = { nombre: true, apellido: true, mail: true } as const;
/** El nombre de quien hizo algo o, si no lo cargó, su mail. */
const nombreDe = (quien: { nombre: string | null; apellido: string | null; mail: string | null } | null): string | null =>
  [quien?.nombre, quien?.apellido].filter(Boolean).join(' ') || (quien?.mail ?? null);

/** Un mes que solo estuvo marcado sin cobro, y se le quitó la marca, nunca se abrió: no hay apertura anulada que mostrar. */
const estadoDe = (fila: { estado: string; abierto_en: Date | null } | null | undefined): Mes['estado'] =>
  !fila || (fila.estado === 'anulado' && fila.abierto_en === null) ? 'sin_abrir' : (fila.estado as Mes['estado']);

/** Los meses de la escuela y su apertura, que genera las cuotas (CU-10). Las cuotas nunca se generan solas (RN-03). */
@Injectable()
export class MesesService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
    private readonly montos: MontosService,
    private readonly imputaciones: ImputacionesService,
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
        const estado = estadoDe(fila);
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
          const momento = this.reloj.ahora();
          const mesId = await this.fijarCondiciones(tx, contexto, periodo, apertura, momento);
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
          const delMes = Prisma.sql`select alumno_id from cuota where escuela_id = ${contexto.escuelaId} and mes_id = ${mesId} and estado = 'vigente'`;
          await this.imputaciones.descontarSaldosAFavor(tx, contexto.escuelaId, delMes, momento);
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

  /**
   * Anula la apertura si ninguna cuota tiene pagos posteriores (RN-61). Las cuotas y sus recargos quedan anulados, y lo
   * que se había descontado vuelve a ser saldo a favor, o paga otras cuotas que deba (RN-14).
   */
  async anularApertura(contexto: ContextoDeEscuela, periodo: string, motivo: string): Promise<Mes> {
    const { escuelaId, usuarioId } = contexto;
    return this.baseDeDatos.enEscuela(
      contexto,
      async (tx) => {
        const mes = await this.tomarMes(tx, escuelaId, periodo);
        if (mes?.estado !== 'abierto') throw new ConflictoError('El mes no está abierto: no hay una apertura para anular.');
        // La escuela antes que los alumnos, como al generar las cuotas.
        await tx.$queryRaw`select 1 as ok from escuela where id = ${escuelaId} for no key update`;
        await tx.$queryRaw`
          select count(*)::int as tomados from (
            select a.id from alumno a where a.escuela_id = ${escuelaId} and a.id in (select alumno_id from cuota where escuela_id = ${escuelaId} and mes_id = ${mes.id})
            order by a.id for no key update) t`;
        const conPagos = await this.contarConPagos(tx, escuelaId, mes.id);
        if (conPagos > 0) {
          throw new ReglaDeNegocioError('RN-61', `No se puede anular la apertura: ${conPagos === 1 ? 'una cuota ya tiene' : `${conPagos} cuotas ya tienen`} pagos registrados. Corregí las cuotas que estén mal de a una.`);
        }
        const delMes = { escuela_id: escuelaId, mes_id: mes.id };
        const ahora = this.reloj.ahora();
        await this.imputaciones.revertir(tx, { OR: [{ cuota: delMes }, { recargo: { cuota: delMes } }] });
        await tx.recargo.updateMany({ where: { cuota: delMes, estado: 'vigente' }, data: { estado: 'anulado', cerrado_por: usuarioId, cerrado_en: ahora, motivo } });
        const { count: cuotas } = await tx.cuota.updateMany({ where: { ...delMes, estado: 'vigente' }, data: { estado: 'anulada', anulada_por: usuarioId, anulada_en: ahora, motivo_anulacion: motivo } });
        await this.imputaciones.descontarSaldosAFavor(tx, escuelaId, Prisma.sql`select distinct alumno_id from cuota where escuela_id = ${escuelaId} and mes_id = ${mes.id}`, ahora);
        await tx.mes.update({ where: { id: mes.id }, data: { estado: 'anulado' } });
        await tx.mes_anulacion.create({ data: { escuela_id: escuelaId, mes_id: mes.id, anulada_por: usuarioId, anulada_en: ahora, motivo } });
        await this.auditoria.registrar(tx, contexto, { entidad: 'mes', entidadId: mes.id, accion: 'anular_apertura', detalle: { periodo, motivo, cuotas } });
        return this.leer(tx, escuelaId, periodo);
      },
      LIMITE_DE_LA_APERTURA,
    );
  }

  /** Un mes que la escuela no cobra (CU-11, RN-04). Se puede marcar por adelantado. El vencimiento queda: es el de sus cuotas anuladas. */
  async marcarSinCobro(contexto: ContextoDeEscuela, periodo: string): Promise<Mes> {
    const { escuelaId, usuarioId } = contexto;
    const { anio, mes } = enPartes(periodo);
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const [fila] = await tx.$queryRaw<{ id: bigint }[]>`
        insert into mes (escuela_id, anio, mes, estado, sin_cobro_por, sin_cobro_en)
        values (${escuelaId}, ${anio}::smallint, ${mes}::smallint, 'sin_cobro', ${usuarioId}, ${this.reloj.ahora()})
        on conflict (escuela_id, anio, mes) do update
          set estado = excluded.estado, monto = null, sin_cobro_por = excluded.sin_cobro_por, sin_cobro_en = excluded.sin_cobro_en
          where mes.estado = 'anulado'
        returning id`;
      if (!fila) {
        const { estado } = await tx.mes.findUniqueOrThrow({ where: { escuela_id_anio_mes: { escuela_id: escuelaId, anio, mes } } });
        throw new ConflictoError(estado === 'sin_cobro' ? 'El mes ya está marcado como sin cobro.' : 'El mes está abierto y tiene cuotas. Primero hay que anular la apertura.');
      }
      await this.auditoria.registrar(tx, contexto, { entidad: 'mes', entidadId: fila.id, accion: 'marcar_sin_cobro', detalle: { periodo } });
      return this.leer(tx, escuelaId, periodo);
    });
  }

  /** Por si se marcó por error: el mes vuelve a estar sin abrir. */
  async quitarSinCobro(contexto: ContextoDeEscuela, periodo: string): Promise<Mes> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const mes = await this.tomarMes(tx, contexto.escuelaId, periodo);
      if (mes?.estado !== 'sin_cobro') throw new ConflictoError('El mes no está marcado como sin cobro.');
      await tx.mes.update({ where: { id: mes.id }, data: { estado: 'anulado' } });
      await this.auditoria.registrar(tx, contexto, { entidad: 'mes', entidadId: mes.id, accion: 'quitar_sin_cobro', detalle: { periodo } });
      return this.leer(tx, contexto.escuelaId, periodo);
    });
  }

  private async tomarMes(tx: Transaccion, escuelaId: bigint, periodo: string): Promise<{ id: bigint; estado: string } | undefined> {
    const { anio, mes } = enPartes(periodo);
    const [fila] = await tx.$queryRaw<{ id: bigint; estado: string }[]>`select id, estado from mes where escuela_id = ${escuelaId} and anio = ${anio} and mes = ${mes} for update`;
    return fila;
  }

  /** Las cuotas del mes que tienen algo de un pago registrado después de abrirlo. Un saldo a favor anterior no cuenta. */
  private async contarConPagos(tx: Transaccion, escuelaId: bigint, mesId: bigint): Promise<number> {
    const [cuenta] = await tx.$queryRaw<{ cuotas: number }[]>`
      select count(distinct c.id)::int as cuotas
      from cuota c
      join mes m on m.escuela_id = c.escuela_id and m.id = c.mes_id
      left join recargo r on r.escuela_id = c.escuela_id and r.cuota_id = c.id
      join imputacion i on i.escuela_id = c.escuela_id and i.estado = 'vigente' and (i.cuota_id = c.id or i.recargo_id = r.id)
      join pago p on p.escuela_id = i.escuela_id and p.id = i.pago_id
      join operacion o on o.escuela_id = p.escuela_id and o.id = p.operacion_id
      where c.escuela_id = ${escuelaId} and c.mes_id = ${mesId} and c.estado = 'vigente' and o.registrada_en > m.abierto_en`;
    return cuenta?.cuotas ?? 0;
  }

  /** Crea el mes, o vuelve a abrir uno anulado. Si otra apertura está en curso, espera a que termine y se rechaza. */
  private async fijarCondiciones(tx: Transaccion, { escuelaId, usuarioId }: ContextoDeEscuela, periodo: string, { monto, fechaVencimiento }: Apertura, momento: Date): Promise<bigint> {
    const { anio, mes } = enPartes(periodo);
    const [fila] = await tx.$queryRaw<{ id: bigint }[]>`
      insert into mes (escuela_id, anio, mes, estado, monto, fecha_vencimiento, abierto_por, abierto_en)
      values (${escuelaId}, ${anio}::smallint, ${mes}::smallint, 'abierto', ${monto}::numeric, ${fechaVencimiento}::date, ${usuarioId}, ${momento})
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

  private async leer(tx: Transaccion, escuelaId: bigint, periodo: string): Promise<Mes> {
    const { anio, mes } = enPartes(periodo);
    const fila = await tx.mes.findUnique({
      where: { escuela_id_anio_mes: { escuela_id: escuelaId, anio, mes } },
      include: {
        usuario_mes_abierto_porTousuario: { select: QUIEN },
        mes_recargo: { orderBy: { escalon: 'asc' } },
        mes_anulacion: { orderBy: { anulada_en: 'desc' }, include: { usuario: { select: QUIEN } } },
      },
    });
    const configuracion = await tx.configuracion.findUniqueOrThrow({
      where: { escuela_id: escuelaId },
      include: { configuracion_recargo: { orderBy: { escalon: 'asc' } } },
    });
    const anulaciones = (fila?.mes_anulacion ?? []).map(({ usuario, anulada_en, motivo }) => ({ por: nombreDe(usuario), en: anulada_en.toISOString(), motivo }));
    const estado = estadoDe(fila);
    const comun = { periodo, estado, puedeAbrirse: this.puedeAbrirse(periodo, estado), descuentoHermanos: configuracion.descuento_hermanos.toNumber(), abiertoEn: null, abiertoPor: null, anulaciones };

    if (estado === 'sin_cobro') return { ...comun, monto: null, fechaVencimiento: null, recargos: [], resumen: { cuotas: 0, conDescuento: 0, conSaldoAFavor: 0 } };

    if (estado === 'abierto' && fila?.monto && fila.fecha_vencimiento && fila.abierto_en) {
      const vencimiento = aFecha(fila.fecha_vencimiento);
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
        abiertoPor: nombreDe(fila.usuario_mes_abierto_porTousuario),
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
               join pago p on p.escuela_id = i.escuela_id and p.id = i.pago_id
               join operacion o on o.escuela_id = p.escuela_id and o.id = p.operacion_id
               where i.escuela_id = c.escuela_id and i.cuota_id = c.id and i.estado = 'vigente' and o.registrada_en <= m.abierto_en)))::int as "conSaldoAFavor"
      from cuota c
      join mes m on m.escuela_id = c.escuela_id and m.id = c.mes_id
      where c.escuela_id = ${escuelaId} and c.mes_id = ${mesId} and c.estado = 'vigente'`;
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
