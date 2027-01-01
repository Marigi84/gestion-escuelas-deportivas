import { Injectable } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { contiene } from '../comun/busqueda.js';
import { centavos } from '../comun/campos.js';
import { ConflictoError, esRepetido, NoEncontradoError, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { Prisma } from '../generado/prisma/client.js';
import type { Ajuste, AlumnosSinCuota, Cuota, CuotaNueva, FiltroDeCuotas, ListadoDeCuotas } from './cuotas.esquemas.js';
import { activos } from './hermanos.js';
import { ImputacionesService } from './imputaciones.service.js';

const NO_EXISTE_LA_CUOTA = 'No existe esa cuota.';

/** El nombre de quien hizo algo o, si no lo cargó, su mail. */
const nombreDe = (usuario: Prisma.Sql): Prisma.Sql =>
  Prisma.sql`(select coalesce(nullif(trim(concat_ws(' ', u.nombre, u.apellido)), ''), u.mail) from usuario u where u.id = ${usuario})`;
const pesos = (importe: Prisma.Sql): Prisma.Sql => Prisma.sql`(${importe})::numeric(12,2)::text`;
/** Un momento en ISO 8601 y UTC, como los que arma JavaScript. */
const momento = (columna: Prisma.Sql): Prisma.Sql => Prisma.sql`to_char(${columna} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

/** Si el alumno estuvo activo algún día del mes `m`: a quien entró después no le falta esa cuota (RN-30). */
const estuvoActivo = (alumno: Prisma.Sql): Prisma.Sql => Prisma.sql`exists (
  select 1 from permanencia e
  where e.escuela_id = m.escuela_id and e.alumno_id = ${alumno} and e.fecha_alta < make_date(m.anio, m.mes, 1) + interval '1 month'
    and (e.fecha_baja is null or e.fecha_baja >= make_date(m.anio, m.mes, 1)))`;

interface CuotaTomada {
  alumnoId: bigint;
  importe: string;
}

/** Las cuotas de los alumnos y sus correcciones (CU-12, #69, #70). Nada se borra: todo queda con quién, cuándo y por qué. */
@Injectable()
export class CuotasService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
    private readonly imputaciones: ImputacionesService,
  ) {}

  listar(contexto: ContextoDeEscuela, { texto, periodo, estado, pagina, tamano }: FiltroDeCuotas): Promise<ListadoDeCuotas> {
    const condiciones = [Prisma.sql`v.escuela_id = ${contexto.escuelaId}`];
    if (periodo) condiciones.push(Prisma.sql`m.anio = ${Number(periodo.slice(0, 4))} and m.mes = ${Number(periodo.slice(5))}`);
    if (texto) condiciones.push(contiene(Prisma.sql`a.nombre || ' ' || a.apellido || ' ' || a.dni`, texto));
    const con = Prisma.sql`with cuotas as (${this.conSaldo(Prisma.join(condiciones, ' and '))})`;
    const donde = estado ? Prisma.sql`where estado = ${estado}` : Prisma.empty;
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const [cuenta] = await tx.$queryRaw<{ total: number }[]>`${con} select count(*)::int as total from cuotas ${donde}`;
      const datos = await tx.$queryRaw<ListadoDeCuotas['datos']>`
        ${con} select ${COLUMNAS} from cuotas ${donde}
        order by para_buscar(apellido), para_buscar(nombre), alumno_id, periodo desc, cuota_id desc limit ${tamano} offset ${pagina * tamano}`;
      return { datos, pagina, tamano, total: cuenta?.total ?? 0 };
    });
  }

  consultar(contexto: ContextoDeEscuela, id: bigint): Promise<Cuota> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leer(tx, contexto.escuelaId, id));
  }

  /** Los alumnos activos que no tienen cuota de ese mes, por ejemplo porque entraron con el mes ya abierto (RN-30). */
  listarSinCuota(contexto: ContextoDeEscuela, periodo: string): Promise<AlumnosSinCuota> {
    const { escuelaId } = contexto;
    return this.baseDeDatos.enEscuela(contexto, async (tx) => ({
      alumnos: await tx.$queryRaw<AlumnosSinCuota['alumnos']>`
        with ${activos(escuelaId)}
        select a.id::text as id, a.nombre, a.apellido,
          ${pesos(Prisma.sql`case when s.con_hermanos and c.descuento_hermanos > 0 then round(m.monto * (1 - c.descuento_hermanos / 100)) else m.monto end`)} as "importeSugerido",
          exists (select 1 from cuota q where q.escuela_id = m.escuela_id and q.mes_id = m.id and q.alumno_id = a.id and q.generada_en >= m.abierto_en) as anulada
        from mes m
        join configuracion c on c.escuela_id = m.escuela_id
        cross join activos s
        join alumno a on a.escuela_id = m.escuela_id and a.id = s.id
        where m.escuela_id = ${escuelaId} and m.anio = ${Number(periodo.slice(0, 4))} and m.mes = ${Number(periodo.slice(5))} and m.estado = 'abierto'
          and ${estuvoActivo(Prisma.sql`a.id`)}
          and not exists (select 1 from cuota q where q.escuela_id = m.escuela_id and q.mes_id = m.id and q.alumno_id = a.id and q.estado = 'vigente')
        order by para_buscar(a.apellido), para_buscar(a.nombre), a.id`,
    }));
  }

  /** Agrega la cuota de un alumno activo a un mes que ya está abierto, con el importe que se escribe (RN-30). */
  agregar(contexto: ContextoDeEscuela, { periodo, alumnoId, importe }: CuotaNueva): Promise<Cuota> {
    const { escuelaId } = contexto;
    return this.baseDeDatos
      .enEscuela(contexto, async (tx) => {
        const [mes] = await tx.$queryRaw<{ id: bigint; estado: string }[]>`
          select id, estado from mes where escuela_id = ${escuelaId} and anio = ${Number(periodo.slice(0, 4))} and mes = ${Number(periodo.slice(5))} for share`;
        if (mes?.estado !== 'abierto') throw new ConflictoError('El mes no está abierto: las cuotas se generan al abrirlo.');
        const alumno = BigInt(alumnoId);
        await this.tomarAlumno(tx, escuelaId, alumno);
        if (!(await tx.permanencia.findFirst({ where: { escuela_id: escuelaId, alumno_id: alumno, fecha_baja: null } }))) {
          throw new ReglaDeNegocioError('RN-30', 'El alumno está dado de baja. Para cobrarle una cuota, primero reactivalo.');
        }
        const [enEseMes] = await tx.$queryRaw<{ estuvo: boolean }[]>`select ${estuvoActivo(Prisma.sql`${alumno}::bigint`)} as estuvo from mes m where m.id = ${mes.id}`;
        if (!enEseMes?.estuvo) throw new ReglaDeNegocioError('RN-30', 'El alumno no estaba activo en ese mes.');
        const ahora = this.reloj.ahora();
        const { id } = await tx.cuota.create({
          data: { escuela_id: escuelaId, mes_id: mes.id, alumno_id: alumno, generada_en: ahora, monto: importe, descuento: 0, estado: 'vigente' },
          select: { id: true },
        });
        await this.auditoria.registrar(tx, contexto, { entidad: 'cuota', entidadId: id, accion: 'agregar_cuota', detalle: { periodo, alumnoId, importe } });
        await this.repartirSaldo(tx, escuelaId, alumno, ahora);
        return this.leer(tx, escuelaId, id);
      })
      .catch((error: unknown) => {
        if (esRepetido(error)) throw new ConflictoError('El alumno ya tiene una cuota de ese mes.');
        throw error;
      });
  }

  /** Cambia el importe (RN-33). Si ya se había pagado más, la diferencia pasa a lo que deba o queda a favor. */
  ajustar(contexto: ContextoDeEscuela, id: bigint, { importeAnterior, importeNuevo, motivo }: Ajuste): Promise<Cuota> {
    const { escuelaId, usuarioId } = contexto;
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const { alumnoId, importe } = await this.tomarCuota(tx, escuelaId, id);
      if (centavos(importe) !== centavos(importeAnterior)) throw new ConflictoError('El importe de la cuota cambió mientras tanto. Revisala de nuevo.');
      if (centavos(importe) === centavos(importeNuevo)) throw new ReglaDeNegocioError('RN-33', 'El importe nuevo es igual al que ya tiene la cuota.');
      const ahora = this.reloj.ahora();
      await tx.ajuste.create({ data: { escuela_id: escuelaId, cuota_id: id, realizado_en: ahora, realizado_por: usuarioId, importe_anterior: importe, importe_nuevo: importeNuevo, motivo } });
      await this.auditoria.registrar(tx, contexto, { entidad: 'cuota', entidadId: id, accion: 'ajustar_cuota', detalle: { importeAnterior: importe, importeNuevo, motivo } });
      await this.imputaciones.recortar(tx, escuelaId, id, importeNuevo, ahora);
      await this.repartirSaldo(tx, escuelaId, alumnoId, ahora);
      return this.leer(tx, escuelaId, id);
    });
  }

  /** Anula la cuota y sus recargos (RN-33). Lo que ya se había pagado pasa a lo que deba o queda a favor. */
  anular(contexto: ContextoDeEscuela, id: bigint, motivo: string): Promise<Cuota> {
    const { escuelaId, usuarioId } = contexto;
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const { alumnoId, importe } = await this.tomarCuota(tx, escuelaId, id);
      const ahora = this.reloj.ahora();
      await this.imputaciones.revertir(tx, { OR: [{ cuota_id: id }, { recargo: { cuota_id: id } }] });
      await tx.recargo.updateMany({ where: { cuota_id: id, estado: 'vigente' }, data: { estado: 'anulado', cerrado_por: usuarioId, cerrado_en: ahora, motivo } });
      await tx.cuota.update({ where: { id }, data: { estado: 'anulada', anulada_por: usuarioId, anulada_en: ahora, motivo_anulacion: motivo } });
      await this.auditoria.registrar(tx, contexto, { entidad: 'cuota', entidadId: id, accion: 'anular_cuota', detalle: { importe, motivo } });
      await this.repartirSaldo(tx, escuelaId, alumnoId, ahora);
      return this.leer(tx, escuelaId, id);
    });
  }

  /** Condona (RN-10) o anula (RN-33) un recargo. Devuelve su cuota, que es lo que se muestra. */
  cerrarRecargo(contexto: ContextoDeEscuela, id: bigint, estado: 'condonado' | 'anulado', motivo: string): Promise<Cuota> {
    const { escuelaId, usuarioId } = contexto;
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const recargo = await tx.recargo.findFirst({ where: { id, escuela_id: escuelaId }, select: { cuota_id: true } });
      if (!recargo) throw new NoEncontradoError('No existe ese recargo.');
      const { alumnoId } = await this.tomarCuota(tx, escuelaId, recargo.cuota_id, 'La cuota de este recargo está anulada, y el recargo también.');
      const ahora = this.reloj.ahora();
      const { count } = await tx.recargo.updateMany({ where: { id, estado: 'vigente' }, data: { estado, cerrado_por: usuarioId, cerrado_en: ahora, motivo } });
      if (count === 0) throw new ConflictoError('El recargo ya estaba condonado o anulado.');
      await this.imputaciones.revertir(tx, { recargo_id: id });
      await this.auditoria.registrar(tx, contexto, {
        entidad: 'recargo',
        entidadId: id,
        accion: estado === 'condonado' ? 'condonar_recargo' : 'anular_recargo',
        detalle: { cuotaId: recargo.cuota_id.toString(), motivo },
      });
      await this.repartirSaldo(tx, escuelaId, alumnoId, ahora);
      return this.leer(tx, escuelaId, recargo.cuota_id);
    });
  }

  /**
   * Toma la cuota para corregirla, en el orden de todas las transacciones: el mes, el alumno y sus deudas. Con el mes
   * tomado para compartir, nadie anula su apertura en el medio.
   */
  private async tomarCuota(tx: Transaccion, escuelaId: bigint, id: bigint, siEstaAnulada = 'La cuota ya está anulada.'): Promise<CuotaTomada> {
    const cuota = await tx.cuota.findFirst({ where: { id, escuela_id: escuelaId }, select: { alumno_id: true, mes_id: true } });
    if (!cuota) throw new NoEncontradoError(NO_EXISTE_LA_CUOTA);
    await tx.$queryRaw`select 1 as ok from mes where id = ${cuota.mes_id} for share`;
    await this.tomarAlumno(tx, escuelaId, cuota.alumno_id);
    const [vigente] = await tx.$queryRaw<{ importe: string }[]>`select importe::text as importe from v_cuota where escuela_id = ${escuelaId} and cuota_id = ${id} and estado = 'vigente'`;
    if (!vigente) throw new ConflictoError(siEstaAnulada);
    return { alumnoId: cuota.alumno_id, importe: vigente.importe };
  }

  private async tomarAlumno(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<void> {
    const filas = await tx.$queryRaw<unknown[]>`select 1 as ok from alumno where escuela_id = ${escuelaId} and id = ${id} for update`;
    if (filas.length === 0) throw new NoEncontradoError('No existe ese alumno.');
  }

  /** Nadie queda debiendo una cuota y con saldo a favor a la vez (RN-14). */
  private repartirSaldo(tx: Transaccion, escuelaId: bigint, alumnoId: bigint, ahora: Date): Promise<void> {
    return this.imputaciones.descontarSaldosAFavor(tx, escuelaId, Prisma.sql`select ${alumnoId}::bigint as alumno_id`, ahora);
  }

  /** Cada cuota con sus recargos, lo pagado y su estado. Los importes de una anulada quedan a la vista, pero no debe nada. */
  private conSaldo(donde: Prisma.Sql): Prisma.Sql {
    return Prisma.sql`
      select t.*, case when anulada then 0 else importe + recargo - pagado end as saldo,
             case when anulada then 'anulada' when importe + recargo <= pagado then 'pagada' when vencimiento < ${this.reloj.hoy()}::date then 'vencida' else 'por_vencer' end as estado
      from (
        select v.cuota_id, v.alumno_id, a.nombre, a.apellido, to_char(make_date(m.anio, m.mes, 1), 'YYYY-MM') as periodo, m.fecha_vencimiento as vencimiento,
               v.estado = 'anulada' as anulada, v.importe, coalesce(r.importe, 0) as recargo, coalesce(ic.importe, 0) + coalesce(r.pagado, 0) as pagado
        from v_cuota v
        join mes m on m.escuela_id = v.escuela_id and m.id = v.mes_id
        join alumno a on a.escuela_id = v.escuela_id and a.id = v.alumno_id
        left join lateral (
          select sum(i.importe) as importe from imputacion i where i.escuela_id = v.escuela_id and i.cuota_id = v.cuota_id and i.estado = 'vigente'
        ) ic on true
        left join lateral (
          select sum(q.importe) as importe,
                 sum((select sum(i.importe) from imputacion i where i.escuela_id = q.escuela_id and i.recargo_id = q.id and i.estado = 'vigente')) as pagado
          from recargo q where q.escuela_id = v.escuela_id and q.cuota_id = v.cuota_id and q.estado = 'vigente'
        ) r on true
        where ${donde}
      ) t`;
  }

  private async leer(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<Cuota> {
    const [cuota] = await tx.$queryRaw<Cuota[]>`
      with cuotas as (${this.conSaldo(Prisma.sql`v.escuela_id = ${escuelaId} and v.cuota_id = ${id}`)})
      select ${COLUMNAS}, ${pesos(Prisma.sql`c.monto`)} as monto, c.descuento::float8 as descuento, ${momento(Prisma.sql`c.generada_en`)} as "generadaEn",
        case when c.estado = 'anulada' then json_build_object('por', ${nombreDe(Prisma.sql`c.anulada_por`)}, 'en', ${momento(Prisma.sql`c.anulada_en`)}, 'motivo', c.motivo_anulacion) end as anulacion,
        coalesce((select json_agg(json_build_object('id', j.id::text, 'importeAnterior', ${pesos(Prisma.sql`j.importe_anterior`)}, 'importeNuevo', ${pesos(Prisma.sql`j.importe_nuevo`)},
                    'motivo', j.motivo, 'por', ${nombreDe(Prisma.sql`j.realizado_por`)}, 'en', ${momento(Prisma.sql`j.realizado_en`)}) order by j.realizado_en, j.id)
                  from ajuste j where j.escuela_id = c.escuela_id and j.cuota_id = c.id), '[]') as ajustes,
        coalesce((select json_agg(json_build_object('id', r.id::text, 'porcentaje', r.porcentaje::float8, 'importe', ${pesos(Prisma.sql`r.importe`)},
                    'pagado', ${pesos(Prisma.sql`coalesce((select sum(i.importe) from imputacion i where i.escuela_id = r.escuela_id and i.recargo_id = r.id and i.estado = 'vigente'), 0)`)},
                    'fechaAplicacion', r.fecha_aplicacion::text, 'estado', r.estado,
                    'cierre', case when r.estado <> 'vigente' then json_build_object('por', ${nombreDe(Prisma.sql`r.cerrado_por`)}, 'en', ${momento(Prisma.sql`r.cerrado_en`)}, 'motivo', r.motivo) end)
                    order by r.fecha_aplicacion, r.escalon, r.id)
                  from recargo r where r.escuela_id = c.escuela_id and r.cuota_id = c.id), '[]') as recargos,
        coalesce((select json_agg(json_build_object('id', i.id::text, 'fecha', o.fecha_pago::text, 'formaDePago', f.nombre, 'importe', ${pesos(Prisma.sql`i.importe`)},
                    'deRecargo', i.recargo_id is not null) order by o.fecha_pago, i.id)
                  from imputacion i
                  join pago p on p.escuela_id = i.escuela_id and p.id = i.pago_id
                  join operacion o on o.escuela_id = p.escuela_id and o.id = p.operacion_id
                  join forma_pago f on f.id = o.forma_pago_id
                  where i.escuela_id = c.escuela_id and i.estado = 'vigente'
                    and (i.cuota_id = c.id or i.recargo_id in (select r.id from recargo r where r.escuela_id = c.escuela_id and r.cuota_id = c.id))), '[]') as pagos
      from cuotas join cuota c on c.id = cuotas.cuota_id`;
    if (!cuota) throw new NoEncontradoError(NO_EXISTE_LA_CUOTA);
    return cuota;
  }
}

const COLUMNAS = Prisma.sql`cuotas.cuota_id::text as id, json_build_object('id', cuotas.alumno_id::text, 'nombre', cuotas.nombre, 'apellido', cuotas.apellido) as alumno,
  cuotas.periodo, cuotas.vencimiento::text as "fechaVencimiento", cuotas.estado, ${pesos(Prisma.sql`cuotas.importe`)} as importe, ${pesos(Prisma.sql`cuotas.recargo`)} as recargo,
  ${pesos(Prisma.sql`cuotas.pagado`)} as pagado, ${pesos(Prisma.sql`cuotas.saldo`)} as saldo`;
