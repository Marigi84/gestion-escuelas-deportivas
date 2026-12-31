import { Injectable } from '@nestjs/common';
import { tomarAlumno } from '../alumnos/tomar-alumno.js';
import { AuditoriaService, diferencias } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { centavos } from '../comun/campos.js';
import { ConflictoError, esRepetido, NoEncontradoError, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { momento, nombreDe, pesos } from '../comun/sql.js';
import { Prisma } from '../generado/prisma/client.js';
import type {
  CambiosDeEvento, Evento, EventoNuevo, FiltroDeEventos, FiltroDeInscripciones, Inscripcion, ListadoDeEventos, ListadoDeInscripciones,
} from './eventos.esquemas.js';

export const NO_EXISTE_EL_EVENTO = 'No existe ese evento.';
export const NO_EXISTE_LA_INSCRIPCION = 'No existe esa inscripción.';

const COLUMNAS_DE_EVENTO = Prisma.sql`e.id::text as id, e.nombre, e.fecha::text as fecha, e.descripcion, ${pesos(Prisma.sql`e.precio`)} as precio,
  (select count(*)::int from inscripcion_evento i where i.escuela_id = e.escuela_id and i.evento_id = e.id and i.estado = 'vigente') as anotados`;

/** Los eventos y quiénes están anotados (CU-13, #77, #78). Nada se borra. */
@Injectable()
export class EventosService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
  ) {}

  listar(contexto: ContextoDeEscuela, { desde, hasta, pagina, tamano }: FiltroDeEventos): Promise<ListadoDeEventos> {
    const condiciones = [Prisma.sql`e.escuela_id = ${contexto.escuelaId}`];
    if (desde) condiciones.push(Prisma.sql`e.fecha >= ${desde}::date`);
    if (hasta) condiciones.push(Prisma.sql`e.fecha <= ${hasta}::date`);
    const donde = Prisma.join(condiciones, ' and ');
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const [cuenta] = await tx.$queryRaw<{ total: number }[]>`select count(*)::int as total from evento e where ${donde}`;
      const datos = await tx.$queryRaw<ListadoDeEventos['datos']>`
        select ${COLUMNAS_DE_EVENTO} from evento e where ${donde} order by e.fecha desc, e.id desc limit ${tamano} offset ${pagina * tamano}`;
      return { datos, pagina, tamano, total: cuenta?.total ?? 0 };
    });
  }

  consultar(contexto: ContextoDeEscuela, id: bigint): Promise<Evento> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leer(tx, contexto.escuelaId, id));
  }

  crear(contexto: ContextoDeEscuela, { nombre, fecha, descripcion = null, precio }: EventoNuevo): Promise<Evento> {
    const { escuelaId } = contexto;
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const { id } = await tx.evento.create({ data: { escuela_id: escuelaId, nombre, fecha: new Date(fecha), descripcion, precio }, select: { id: true } });
      await this.auditoria.registrar(tx, contexto, { entidad: 'evento', entidadId: id, accion: 'crear_evento', detalle: { nombre, fecha, precio } });
      return this.leer(tx, escuelaId, id);
    });
  }

  /** El precio nuevo vale para quienes se anoten después (RN-56). */
  modificar(contexto: ContextoDeEscuela, id: bigint, { nombre, fecha, descripcion, precio, precioAnterior }: CambiosDeEvento): Promise<Evento> {
    const { escuelaId } = contexto;
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      await tx.$queryRaw`select 1 as ok from evento where escuela_id = ${escuelaId} and id = ${id} for no key update`;
      const antes = await this.leer(tx, escuelaId, id);
      if (centavos(antes.precio) !== centavos(precioAnterior)) throw new ConflictoError('El precio del evento cambió mientras tanto. Revisalo de nuevo.');
      await tx.evento.update({ where: { id }, data: { nombre, fecha: new Date(fecha), descripcion, precio } });
      const despues = await this.leer(tx, escuelaId, id);
      const cambios = diferencias(
        { nombre: antes.nombre, fecha: antes.fecha, descripcion: antes.descripcion, precio: antes.precio },
        { nombre: despues.nombre, fecha: despues.fecha, descripcion: despues.descripcion, precio: despues.precio },
      );
      if (cambios) await this.auditoria.registrar(tx, contexto, { entidad: 'evento', entidadId: id, accion: 'modificar_evento', detalle: cambios });
      return despues;
    });
  }

  listarInscripciones(contexto: ContextoDeEscuela, eventoId: bigint, { categoria, estado, pagina, tamano }: FiltroDeInscripciones): Promise<ListadoDeInscripciones> {
    const { escuelaId } = contexto;
    const condiciones = [Prisma.sql`i.escuela_id = ${escuelaId} and i.evento_id = ${eventoId}`];
    if (categoria !== undefined) condiciones.push(Prisma.sql`a.categoria = ${categoria}`);
    if (estado) condiciones.push(Prisma.sql`i.estado = ${estado}`);
    const donde = Prisma.join(condiciones, ' and ');
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      await this.leer(tx, escuelaId, eventoId);
      const [cuenta] = await tx.$queryRaw<{ total: number }[]>`select count(*)::int as total from ${DESDE_INSCRIPCIONES} where ${donde}`;
      const datos = await tx.$queryRaw<ListadoDeInscripciones['datos']>`
        select ${COLUMNAS_DE_INSCRIPCION} from ${DESDE_INSCRIPCIONES} where ${donde}
        order by para_buscar(a.apellido), para_buscar(a.nombre), a.id, i.id desc limit ${tamano} offset ${pagina * tamano}`;
      return { datos, pagina, tamano, total: cuenta?.total ?? 0 };
    });
  }

  /** Anota a un alumno activo y genera su deuda por el precio de este momento, una sola vez (RN-56). */
  anotar(contexto: ContextoDeEscuela, eventoId: bigint, alumnoId: bigint): Promise<Inscripcion> {
    const { escuelaId } = contexto;
    return this.baseDeDatos
      .enEscuela(contexto, async (tx) => {
        // El evento primero y para compartir: el precio no cambia hasta que la inscripción quede guardada.
        const [evento] = await tx.$queryRaw<{ precio: string }[]>`select precio::text as precio from evento where escuela_id = ${escuelaId} and id = ${eventoId} for share`;
        if (!evento) throw new NoEncontradoError(NO_EXISTE_EL_EVENTO);
        const { activo } = await tomarAlumno(tx, escuelaId, alumnoId);
        if (!activo) throw new ReglaDeNegocioError('RN-56', 'El alumno está dado de baja. Para anotarlo, primero reactivalo.');
        const { id } = await tx.inscripcion_evento.create({
          data: { escuela_id: escuelaId, evento_id: eventoId, alumno_id: alumnoId, inscripta_en: this.reloj.ahora(), precio: evento.precio, estado: 'vigente' },
          select: { id: true },
        });
        await this.auditoria.registrar(tx, contexto, {
          entidad: 'inscripcion_evento',
          entidadId: id,
          accion: 'anotar_alumno',
          detalle: { eventoId: eventoId.toString(), alumnoId: alumnoId.toString(), precio: evento.precio },
        });
        return this.leerInscripcion(tx, escuelaId, id);
      })
      .catch((error: unknown) => {
        // ux_inscripcion_vigente: también cuando llegan dos envíos a la vez.
        if (esRepetido(error)) throw new ConflictoError('El alumno ya está anotado en este evento.');
        throw error;
      });
  }

  /** Deja de deber y se lo puede anotar de nuevo (RN-33). Con pagos no se puede: quedaría plata sin destino. */
  anular(contexto: ContextoDeEscuela, eventoId: bigint, id: bigint, motivo: string): Promise<Inscripcion> {
    const { escuelaId, usuarioId } = contexto;
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const inscripcion = await tx.inscripcion_evento.findFirst({ where: { id, escuela_id: escuelaId, evento_id: eventoId }, select: { alumno_id: true, precio: true } });
      if (!inscripcion) throw new NoEncontradoError(NO_EXISTE_LA_INSCRIPCION);
      // El alumno y después la deuda, como en todas las transacciones. Se anula aunque esté de baja.
      await tomarAlumno(tx, escuelaId, inscripcion.alumno_id);
      const [fila] = await tx.$queryRaw<{ estado: string }[]>`select estado from inscripcion_evento where escuela_id = ${escuelaId} and id = ${id} for update`;
      if (fila?.estado !== 'vigente') throw new ConflictoError('La inscripción ya está anulada.');
      if (await tx.imputacion.findFirst({ where: { escuela_id: escuelaId, inscripcion_evento_id: id, estado: 'vigente' }, select: { id: true } })) {
        throw new ReglaDeNegocioError('RN-33', 'Esta inscripción tiene pagos. Primero hay que anular el pago y después la inscripción.');
      }
      await tx.inscripcion_evento.update({ where: { id }, data: { estado: 'anulada', anulada_por: usuarioId, anulada_en: this.reloj.ahora(), motivo_anulacion: motivo } });
      await this.auditoria.registrar(tx, contexto, {
        entidad: 'inscripcion_evento',
        entidadId: id,
        accion: 'anular_inscripcion',
        detalle: { eventoId: eventoId.toString(), precio: inscripcion.precio.toFixed(2), motivo },
      });
      return this.leerInscripcion(tx, escuelaId, id);
    });
  }

  private async leer(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<Evento> {
    const [evento] = await tx.$queryRaw<Evento[]>`select ${COLUMNAS_DE_EVENTO} from evento e where e.escuela_id = ${escuelaId} and e.id = ${id}`;
    if (!evento) throw new NoEncontradoError(NO_EXISTE_EL_EVENTO);
    return evento;
  }

  private async leerInscripcion(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<Inscripcion> {
    const [inscripcion] = await tx.$queryRaw<Inscripcion[]>`select ${COLUMNAS_DE_INSCRIPCION} from ${DESDE_INSCRIPCIONES} where i.escuela_id = ${escuelaId} and i.id = ${id}`;
    if (!inscripcion) throw new NoEncontradoError(NO_EXISTE_LA_INSCRIPCION);
    return inscripcion;
  }
}

const DESDE_INSCRIPCIONES = Prisma.sql`inscripcion_evento i
  join v_alumno a on a.escuela_id = i.escuela_id and a.id = i.alumno_id
  left join lateral (
    select coalesce(sum(m.importe), 0) as total from imputacion m where m.escuela_id = i.escuela_id and m.inscripcion_evento_id = i.id and m.estado = 'vigente'
  ) p on true`;

const COLUMNAS_DE_INSCRIPCION = Prisma.sql`i.id::text as id, json_build_object('id', a.id::text, 'nombre', a.nombre, 'apellido', a.apellido) as alumno, a.categoria,
  ${pesos(Prisma.sql`i.precio`)} as precio, ${pesos(Prisma.sql`p.total`)} as pagado, ${pesos(Prisma.sql`case when i.estado = 'anulada' then 0 else i.precio - p.total end`)} as saldo,
  i.estado, ${momento(Prisma.sql`i.inscripta_en`)} as "inscriptaEn",
  case when i.estado = 'anulada' then json_build_object('por', ${nombreDe(Prisma.sql`i.anulada_por`)}, 'en', ${momento(Prisma.sql`i.anulada_en`)}, 'motivo', i.motivo_anulacion) end as anulacion`;
