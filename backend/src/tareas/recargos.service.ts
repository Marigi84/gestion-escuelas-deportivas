import { Injectable, Logger } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, fijarEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { ImputacionesService } from '../cuotas/imputaciones.service.js';
import { Prisma } from '../generado/prisma/client.js';

export interface ResultadoDeRecargos {
  aplicados: number;
  /** Escuelas en las que no se pudo. */
  fallidas: number;
}

/** Recorre todas las cuotas de la escuela con deuda: tiene más tiempo que las demás operaciones. */
const LIMITE_POR_ESCUELA = 30_000;

/** Aplica los recargos por mora de las cuotas vencidas (#71, CU-24, RN-08, RN-09). La tarea corre todos los días. */
@Injectable()
export class RecargosService {
  private readonly registro = new Logger(RecargosService.name);

  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
    private readonly imputaciones: ImputacionesService,
  ) {}

  /** Una transacción por escuela: si una falla, queda como estaba y se reintenta al día siguiente. No frena a las demás. */
  async aplicarVencidos(): Promise<ResultadoDeRecargos> {
    const escuelas = await this.baseDeDatos.$queryRaw<{ id: bigint }[]>`select id from escuela where estado = 'activa' order by id`;
    const resultado = { aplicados: 0, fallidas: 0 };
    for (const { id } of escuelas) {
      try {
        resultado.aplicados += await this.baseDeDatos.$transaction((tx) => this.aplicarEnEscuela(tx, id), { timeout: LIMITE_POR_ESCUELA });
      } catch (error) {
        resultado.fallidas += 1;
        this.registro.error(`Escuela ${id}: no se pudieron aplicar los recargos. ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return resultado;
  }

  private async aplicarEnEscuela(tx: Transaccion, escuelaId: bigint): Promise<number> {
    await fijarEscuela(tx, escuelaId);
    const pendientes = this.pendientes(escuelaId);
    const [hay] = await tx.$queryRaw<{ hay: boolean }[]>`select exists (${pendientes}) as hay`;
    if (!hay?.hay) return 0;

    // En el orden de todas las transacciones: los meses, la escuela y los alumnos. Así nadie ajusta ni anula en el medio, y lo
    // que falta pagar se calcula con todo tomado.
    await tx.$queryRaw`select count(*)::int as tomados from (select id from mes where escuela_id = ${escuelaId} and estado = 'abierto' order by id for share) m`;
    await tx.$queryRaw`select 1 as ok from escuela where id = ${escuelaId} for no key update`;
    await tx.$queryRaw`select count(*)::int as tomados from (
      select a.id from alumno a where a.escuela_id = ${escuelaId} and a.id in (select alumno_id from (${pendientes}) p) order by a.id for no key update) t`;
    // Quien ya pagó no está en mora, aunque su pago todavía figure como saldo a favor (RN-15).
    await this.imputaciones.descontarSaldosAFavor(tx, escuelaId, Prisma.sql`select distinct alumno_id from (${pendientes}) p`, this.reloj.ahora());

    const porEscalon = await tx.$queryRaw<{ mesId: bigint; periodo: string; escalon: number; porcentaje: number; fechaAplicacion: string; recargos: number; total: string }[]>`
      with nuevos as (
        insert into recargo (escuela_id, cuota_id, escalon, porcentaje, importe, fecha_aplicacion, estado)
        select ${escuelaId}, cuota_id, escalon, porcentaje, importe, fecha_aplicacion, 'vigente' from (${pendientes}) p order by cuota_id, escalon
        returning cuota_id, escalon, porcentaje, importe, fecha_aplicacion
      )
      select m.id as "mesId", to_char(make_date(m.anio, m.mes, 1), 'YYYY-MM') as periodo, n.escalon, n.porcentaje::float8 as porcentaje,
             n.fecha_aplicacion::text as "fechaAplicacion", count(*)::int as recargos, sum(n.importe)::text as total
      from nuevos n
      join cuota c on c.escuela_id = ${escuelaId} and c.id = n.cuota_id
      join mes m on m.escuela_id = c.escuela_id and m.id = c.mes_id
      group by m.id, n.escalon, n.porcentaje, n.fecha_aplicacion
      order by m.id, n.escalon`;
    for (const { mesId, ...detalle } of porEscalon) {
      await this.auditoria.registrar(tx, { escuelaId, usuarioId: null }, { entidad: 'mes', entidadId: mesId, accion: 'aplicar_recargos', detalle });
    }
    return porEscalon.reduce((total, { recargos }) => total + recargos, 0);
  }

  /**
   * Los recargos que corresponden hoy y todavía no se aplicaron. Se calculan sobre lo que falta pagar de la cuota, sin contar
   * otros recargos, y al peso. Cada escalón se aplica una sola vez: si el administrador lo condonó o lo anuló, no vuelve
   * (RN-10). A una cuota agregada cuando ya había pasado la fecha tampoco le corresponde: nunca se pudo pagar a tiempo. Tampoco a la que se le aumentó el
   * importe después de esa fecha: si el recargo no se había aplicado, es porque estaba al día.
   */
  private pendientes(escuelaId: bigint): Prisma.Sql {
    // Primero las cuotas a las que les falta un recargo, que casi siempre son pocas, y después lo que deben. Con `not in`, y no
    // `not exists`, PostgreSQL arma una sola vez la lista de los ya aplicados aunque sus estadísticas estén viejas.
    return Prisma.sql`
      with sin_recargo as materialized (
        select c.id as cuota_id, c.alumno_id, mr.escalon, mr.porcentaje, mr.fecha_aplicacion
        from mes m
        join mes_recargo mr on mr.escuela_id = m.escuela_id and mr.mes_id = m.id and mr.fecha_aplicacion <= ${this.reloj.hoy()}::date
        join cuota c on c.escuela_id = m.escuela_id and c.mes_id = m.id and c.estado = 'vigente'
          and (c.generada_en at time zone 'America/Argentina/Buenos_Aires')::date < mr.fecha_aplicacion
        where m.escuela_id = ${escuelaId} and m.estado = 'abierto'
          and not exists (
            select 1 from ajuste j
            where j.escuela_id = c.escuela_id and j.cuota_id = c.id and j.importe_nuevo > j.importe_anterior
              and (j.realizado_en at time zone 'America/Argentina/Buenos_Aires')::date > mr.fecha_aplicacion
          )
          and (c.id, mr.escalon) not in (select r.cuota_id, r.escalon from recargo r where r.escuela_id = ${escuelaId})
      )
      select s.alumno_id, s.cuota_id, s.escalon, s.porcentaje, s.fecha_aplicacion, round(d.saldo * s.porcentaje / 100) as importe
      from sin_recargo s
      join v_deuda d on d.escuela_id = ${escuelaId} and d.tipo = 'cuota' and d.deuda_id = s.cuota_id
      where round(d.saldo * s.porcentaje / 100) > 0`;
  }
}
