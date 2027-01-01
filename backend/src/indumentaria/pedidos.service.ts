import { Injectable } from '@nestjs/common';
import { tomarAlumno } from '../alumnos/tomar-alumno.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { contiene } from '../comun/busqueda.js';
import { centavos } from '../comun/campos.js';
import { ConflictoError, NoEncontradoError, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio, ZONA_DEL_NEGOCIO } from '../comun/reloj-de-negocio.js';
import { momento, nombreDe, pesos } from '../comun/sql.js';
import { Prisma } from '../generado/prisma/client.js';
import type { FiltroDePedidos, ListadoDePedidos, Pedido, PedidoNuevo } from './pedidos.esquemas.js';

export const NO_EXISTE_EL_PEDIDO = 'No existe ese pedido.';

/** El día del pedido en Argentina, que es como se eligió. */
const DIA = Prisma.sql`(p.pedido_en at time zone ${ZONA_DEL_NEGOCIO})::date`;

const DESDE = Prisma.sql`pedido_indumentaria p
  join v_alumno a on a.escuela_id = p.escuela_id and a.id = p.alumno_id
  left join lateral (
    select coalesce(sum(m.importe), 0) as total from imputacion m where m.escuela_id = p.escuela_id and m.pedido_indumentaria_id = p.id and m.estado = 'vigente'
  ) g on true`;

const columnas = (): Prisma.Sql => Prisma.sql`p.id::text as id, json_build_object('id', a.id::text, 'nombre', a.nombre, 'apellido', a.apellido) as alumno, a.categoria,
  (${DIA})::text as fecha, p.descripcion, ${pesos(Prisma.sql`p.importe`)} as importe, ${pesos(Prisma.sql`g.total`)} as pagado,
  ${pesos(Prisma.sql`case when p.estado = 'anulado' then 0 else p.importe - g.total end`)} as saldo, p.estado,
  case when p.estado = 'anulado' then json_build_object('por', ${nombreDe(Prisma.sql`p.anulado_por`)}, 'en', ${momento(Prisma.sql`p.anulado_en`)}, 'motivo', p.motivo_anulacion) end as anulacion`;

/** Los pedidos de indumentaria: una deuda aparte de las cuotas (CU-14, #79, RN-60). */
@Injectable()
export class PedidosService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
  ) {}

  listar(contexto: ContextoDeEscuela, { texto, desde, hasta, categoria, pagina, tamano }: FiltroDePedidos): Promise<ListadoDePedidos> {
    const condiciones = [Prisma.sql`p.escuela_id = ${contexto.escuelaId}`];
    if (texto) condiciones.push(contiene(Prisma.sql`a.nombre || ' ' || a.apellido || ' ' || a.dni`, texto));
    if (desde) condiciones.push(Prisma.sql`${DIA} >= ${desde}::date`);
    if (hasta) condiciones.push(Prisma.sql`${DIA} <= ${hasta}::date`);
    if (categoria !== undefined) condiciones.push(Prisma.sql`a.categoria = ${categoria}`);
    const donde = Prisma.join(condiciones, ' and ');
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const [cuenta] = await tx.$queryRaw<{ total: number }[]>`select count(*)::int as total from ${DESDE} where ${donde}`;
      const datos = await tx.$queryRaw<ListadoDePedidos['datos']>`
        select ${columnas()} from ${DESDE} where ${donde} order by p.pedido_en desc, p.id desc limit ${tamano} offset ${pagina * tamano}`;
      return { datos, pagina, tamano, total: cuenta?.total ?? 0 };
    });
  }

  consultar(contexto: ContextoDeEscuela, id: bigint): Promise<Pedido> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leer(tx, contexto.escuelaId, id));
  }

  /** Registra el pedido o, si la clave ya se usó con los mismos datos, devuelve el que está. */
  registrar(contexto: ContextoDeEscuela, nuevo: PedidoNuevo): Promise<{ pedido: Pedido; repetido: boolean }> {
    const { escuelaId } = contexto;
    const { clave, fecha, importe, descripcion = null } = nuevo;
    const alumnoId = BigInt(nuevo.alumnoId);
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const { activo } = await tomarAlumno(tx, escuelaId, alumnoId);
      // Un reintento devuelve lo registrado aunque mientras tanto el alumno se haya dado de baja.
      const anterior = await this.repetido(tx, escuelaId, nuevo);
      if (anterior) return anterior;
      if (!activo) throw new ReglaDeNegocioError('RN-58', 'El alumno está dado de baja. Para registrarle un pedido, primero reactivalo.');
      if (fecha > this.reloj.hoy()) throw new ReglaDeNegocioError('RN-58', 'La fecha del pedido no puede ser futura.');
      // Al mediodía de Argentina, para que sea el mismo día en cualquier zona cercana. El `on conflict` cubre dos envíos
      // simultáneos de la misma clave para alumnos distintos, que no comparten bloqueo.
      const [insertado] = await tx.$queryRaw<{ id: bigint }[]>`
        insert into pedido_indumentaria (escuela_id, alumno_id, pedido_en, importe, descripcion, estado, clave)
        values (${escuelaId}, ${alumnoId}, ${`${fecha}T12:00:00-03:00`}::timestamptz, ${importe}::numeric, ${descripcion}, 'vigente', ${clave}::uuid)
        on conflict (escuela_id, clave) do nothing
        returning id`;
      if (!insertado) {
        const otro = await this.repetido(tx, escuelaId, nuevo);
        if (!otro) throw new Error('El pedido no se insertó y no se encontró el que tiene la misma clave.');
        return otro;
      }
      await this.auditoria.registrar(tx, contexto, {
        entidad: 'pedido_indumentaria',
        entidadId: insertado.id,
        accion: 'registrar_pedido',
        detalle: { alumnoId: nuevo.alumnoId, fecha, importe },
      });
      return { pedido: await this.leer(tx, escuelaId, insertado.id), repetido: false };
    });
  }

  /** El pedido deja de sumar deuda y queda en el historial (RN-33). Con pagos no se puede: quedaría plata sin destino. */
  anular(contexto: ContextoDeEscuela, id: bigint, motivo: string): Promise<Pedido> {
    const { escuelaId, usuarioId } = contexto;
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const pedido = await tx.pedido_indumentaria.findFirst({ where: { id, escuela_id: escuelaId }, select: { alumno_id: true, importe: true } });
      if (!pedido) throw new NoEncontradoError(NO_EXISTE_EL_PEDIDO);
      // El alumno y después la deuda, como en todas las transacciones. Se anula aunque esté de baja.
      await tomarAlumno(tx, escuelaId, pedido.alumno_id);
      const [fila] = await tx.$queryRaw<{ estado: string }[]>`select estado from pedido_indumentaria where escuela_id = ${escuelaId} and id = ${id} for update`;
      if (fila?.estado !== 'vigente') throw new ConflictoError('El pedido ya está anulado.');
      if (await tx.imputacion.findFirst({ where: { escuela_id: escuelaId, pedido_indumentaria_id: id, estado: 'vigente' }, select: { id: true } })) {
        throw new ReglaDeNegocioError('RN-33', 'Este pedido tiene pagos. Primero hay que anular el pago y después el pedido.');
      }
      await tx.pedido_indumentaria.update({ where: { id }, data: { estado: 'anulado', anulado_por: usuarioId, anulado_en: this.reloj.ahora(), motivo_anulacion: motivo } });
      await this.auditoria.registrar(tx, contexto, { entidad: 'pedido_indumentaria', entidadId: id, accion: 'anular_pedido', detalle: { importe: pedido.importe.toFixed(2), motivo } });
      return this.leer(tx, escuelaId, id);
    });
  }

  /** El pedido que ya tiene esa clave. Si los datos no son los mismos, no es un reintento: 409. */
  private async repetido(tx: Transaccion, escuelaId: bigint, nuevo: PedidoNuevo): Promise<{ pedido: Pedido; repetido: boolean } | null> {
    const [anterior] = await tx.$queryRaw<{ id: bigint }[]>`select id from pedido_indumentaria where escuela_id = ${escuelaId} and clave = ${nuevo.clave}::uuid`;
    if (!anterior) return null;
    const pedido = await this.leer(tx, escuelaId, anterior.id);
    const iguales =
      pedido.alumno.id === nuevo.alumnoId && pedido.fecha === nuevo.fecha && centavos(pedido.importe) === centavos(nuevo.importe) && pedido.descripcion === (nuevo.descripcion ?? null);
    if (!iguales) throw new ConflictoError('Ese pedido ya se había registrado con otros datos. Revisá la lista antes de cargarlo de nuevo.');
    return { pedido, repetido: true };
  }

  private async leer(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<Pedido> {
    const [pedido] = await tx.$queryRaw<Pedido[]>`
      select ${columnas()},
        coalesce((select json_agg(json_build_object('id', i.id::text, 'fecha', o.fecha_pago::text, 'formaDePago', f.nombre, 'importe', ${pesos(Prisma.sql`i.importe`)}) order by o.fecha_pago, i.id)
                  from imputacion i
                  join pago q on q.escuela_id = i.escuela_id and q.id = i.pago_id
                  join operacion o on o.escuela_id = q.escuela_id and o.id = q.operacion_id
                  join forma_pago f on f.id = o.forma_pago_id
                  where i.escuela_id = p.escuela_id and i.pedido_indumentaria_id = p.id and i.estado = 'vigente'), '[]') as pagos
      from ${DESDE} where p.escuela_id = ${escuelaId} and p.id = ${id}`;
    if (!pedido) throw new NoEncontradoError(NO_EXISTE_EL_PEDIDO);
    return pedido;
  }
}
