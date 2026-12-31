import { Injectable } from '@nestjs/common';
import type { Transaccion } from '../comun/base-de-datos.js';
import { Prisma } from '../generado/prisma/client.js';

/** Qué parte de cada pago cancela qué deuda de cuotas (RN-14, RN-15). Quien lo llama ya tiene tomados a los alumnos. */
@Injectable()
export class ImputacionesService {
  /**
   * Reparte los saldos a favor de los alumnos entre lo que deben de cuotas, de lo más viejo a lo más nuevo (RN-14,
   * RN-15). Cada pago y cada deuda ocupan un tramo de una misma recta; donde se cruzan, hay una imputación.
   *
   * @param alumnos una consulta que devuelve la columna `alumno_id`.
   */
  async descontarSaldosAFavor(tx: Transaccion, escuelaId: bigint, alumnos: Prisma.Sql, momento: Date): Promise<void> {
    await tx.$executeRaw`
      with elegidos as materialized (${alumnos}), saldos as materialized (
        select s.alumno_id, s.pago_id, s.saldo, sum(s.saldo) over (partition by s.alumno_id order by s.pago_id) as hasta
        from v_saldo_a_favor s
        where s.escuela_id = ${escuelaId} and s.saldo > 0 and s.alumno_id in (select alumno_id from elegidos)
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
      select ${escuelaId}, s.pago_id, ${momento},
             least(s.hasta, d.hasta) - greatest(s.hasta - s.saldo, d.hasta - d.saldo), 'vigente', d.cuota_id, d.recargo_id
      from saldos s
      join deudas d on d.alumno_id = s.alumno_id and least(s.hasta, d.hasta) > greatest(s.hasta - s.saldo, d.hasta - d.saldo)
      order by s.pago_id, d.hasta`;
  }

  /** Una cuota que ahora vale menos: conserva lo pagado hasta ese importe y libera solo la diferencia, desde el último pago. */
  async recortar(tx: Transaccion, escuelaId: bigint, cuotaId: bigint, importe: string, momento: Date): Promise<void> {
    await tx.$executeRaw`
      with pagadas as (
        select id, pago_id, importe, sum(importe) over (order by id) as hasta
        from imputacion where escuela_id = ${escuelaId} and cuota_id = ${cuotaId} and estado = 'vigente'
      ), liberadas as (
        update imputacion i set estado = 'revertida' from pagadas p
        where i.escuela_id = ${escuelaId} and i.id = p.id and p.hasta > ${importe}::numeric
        returning p.pago_id, p.importe, p.hasta
      )
      insert into imputacion (escuela_id, pago_id, imputada_en, importe, estado, cuota_id)
      select ${escuelaId}, pago_id, ${momento}, ${importe}::numeric - (hasta - importe), 'vigente', ${cuotaId}
      from liberadas where hasta - importe < ${importe}::numeric`;
  }

  /** Lo que se había pagado de estas cuotas o recargos vuelve a ser saldo a favor. Las imputaciones no se borran (RN-61). */
  async revertir(tx: Transaccion, deudas: Prisma.imputacionWhereInput): Promise<void> {
    await tx.imputacion.updateMany({ where: { AND: [deudas, { estado: 'vigente' }] }, data: { estado: 'revertida' } });
  }
}
