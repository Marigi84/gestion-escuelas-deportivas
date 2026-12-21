import { Injectable } from '@nestjs/common';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { ConflictoError, NoEncontradoError, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { centavos, type DatosDePago } from './pagos.esquemas.js';

export interface ReciboRegistrado {
  id: string;
  numero: number;
  emitidoEn: string;
  estado: string;
}

export interface PagoRegistrado {
  id: string;
  numeroParte: number;
  alumnoId: string;
  concepto: string;
  importe: string;
  estado: string;
  recibo: ReciboRegistrado | null;
}

export interface OperacionRegistrada {
  /** `true` si el `operacionId` ya existía: se devuelve lo guardado y no se crea nada (RNF-15). */
  repetida: boolean;
  operacion: {
    id: string;
    formaPagoId: number;
    importe: string;
    fechaPago: string;
    registradaEn: string;
    descripcion: string | null;
    sinConexion: boolean;
    estado: string;
  };
  pagos: PagoRegistrado[];
}

/** Solo para pruebas: corre dentro de la transacción, después de emitir los recibos. */
export type AntesDeConfirmar = (tx: Transaccion) => Promise<void>;

/**
 * Registro de pagos (CU-15 y CU-16), en una sola transacción: todo o nada (RNF-13).
 *
 * Fuera de alcance de esta prueba de concepto: la imputación a las deudas (RN-14, RN-15), el
 * aviso de posible duplicado (RN-12), la fecha futura (S-17) y el permiso por rol.
 */
@Injectable()
export class PagosService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly reloj: RelojDeNegocio,
  ) {}

  /**
   * Registra una operación con sus pagos y recibos, o devuelve la que ya existe con ese `operacionId`.
   *
   * @param antesDeConfirmar gancho solo para pruebas (no sale por HTTP): permite forzar un error
   *   después de numerar y comprobar que el número no se consume (PR-CU15-12).
   */
  async registrar(
    contexto: ContextoDeEscuela,
    datos: DatosDePago,
    antesDeConfirmar?: AntesDeConfirmar,
  ): Promise<OperacionRegistrada> {
    // RN-16 / S-03: las partes tienen que sumar el importe de la operación.
    const suma = datos.partes.reduce((total, parte) => total + centavos(parte.importe), 0n);
    if (suma !== centavos(datos.importe)) {
      throw new ReglaDeNegocioError(
        'RN-16',
        'Las partes del pago tienen que sumar exactamente el importe de la operación.',
      );
    }

    // READ COMMITTED (el nivel por defecto de PostgreSQL), como indica la sección 4.1 del modelo de datos.
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      // 1. La operación va primero. Si el uuid ya existe, el insert espera a que la otra
      //    transacción termine (por el índice único) y después no hace nada.
      //    `on conflict` va sin columna: operacion tiene dos índices únicos (id, y escuela_id + id) y,
      //    con dos envíos a la vez, el choque puede saltar en cualquiera de los dos.
      //    La forma de pago tiene que estar habilitada en la escuela (RN-11); se controla en el
      //    mismo insert para no fallar con una violación de clave foránea.
      const insertada = await tx.$queryRaw<{ id: string }[]>`
        insert into operacion (id, escuela_id, forma_pago_id, importe, fecha_pago, registrada_en,
                               registrada_por, descripcion, sin_conexion, estado)
        select ${datos.operacionId}::uuid, ${contexto.escuelaId}, ${datos.formaPagoId}::smallint,
               ${datos.importe}::numeric, ${datos.fechaPago}::date, ${this.reloj.ahora()},
               ${contexto.usuarioId}, ${datos.descripcion ?? null}, ${datos.sinConexion}, 'confirmada'
        where exists (select 1 from escuela_forma_pago
                      where escuela_id = ${contexto.escuelaId}
                        and forma_pago_id = ${datos.formaPagoId}::smallint and habilitada)
        on conflict do nothing
        returning id`;

      if (insertada.length === 0) {
        return this.resolverSinInsertar(tx, contexto, datos);
      }

      // 2. Un pago por parte.
      const alumnos = new Set(datos.partes.map((parte) => parte.alumnoId));
      const existentes = await tx.alumno.count({ where: { id: { in: [...alumnos] } } });
      if (existentes !== alumnos.size) {
        throw new NoEncontradoError('Alguno de los alumnos no existe.');
      }
      const pagos = [];
      for (const [indice, parte] of datos.partes.entries()) {
        pagos.push(
          await tx.pago.create({
            data: {
              escuela_id: contexto.escuelaId,
              operacion_id: datos.operacionId,
              numero_parte: indice + 1,
              alumno_id: parte.alumnoId,
              concepto: parte.concepto,
              importe: parte.importe,
              estado: 'vigente',
            },
          }),
        );
      }

      // 3. Un recibo por pago, con números consecutivos de la escuela. Es lo último que se
      //    bloquea (orden de la sección 4.1). El UPDATE es atómico y deja la fila del numerador
      //    bloqueada hasta el commit: equivale al `SELECT ... FOR UPDATE` del ADR-009, pero en un
      //    solo paso. Si la transacción se revierte, el contador vuelve atrás y no hay huecos.
      const cantidad = pagos.length;
      const numerador = await tx.$queryRaw<{ ultimo_numero: number }[]>`
        update numerador_recibo set ultimo_numero = ultimo_numero + ${cantidad}
        where escuela_id = ${contexto.escuelaId}
        returning ultimo_numero`;
      const ultimo = numerador[0]?.ultimo_numero;
      if (ultimo === undefined) {
        throw new Error(`La escuela ${contexto.escuelaId} no tiene numerador de recibos.`);
      }
      const primero = ultimo - cantidad + 1;
      const emitidoEn = this.reloj.ahora();
      for (const [indice, pago] of pagos.entries()) {
        await tx.recibo.create({
          data: {
            escuela_id: contexto.escuelaId,
            numero: primero + indice,
            pago_id: pago.id,
            emitido_en: emitidoEn,
            estado: 'vigente',
          },
        });
      }

      // 4. Auditoría en la misma transacción (ADR-008, RNF-17).
      await tx.auditoria.create({
        data: {
          fecha: emitidoEn,
          usuario_id: contexto.usuarioId,
          escuela_id: contexto.escuelaId,
          entidad: 'operacion',
          entidad_id: datos.operacionId,
          accion: 'registrar_pago',
          detalle: {
            importe: datos.importe,
            formaPagoId: datos.formaPagoId,
            sinConexion: datos.sinConexion,
            ...(datos.cargadoEn && { cargadoEn: datos.cargadoEn }),
            pagos: cantidad,
            recibos: { desde: primero, hasta: ultimo },
          },
        },
      });

      await antesDeConfirmar?.(tx);
      return this.leer(tx, datos.operacionId, false);
    });
  }

  /** El insert no creó nada: el uuid ya existe, la forma de pago no sirve o el uuid es de otra escuela. */
  private async resolverSinInsertar(
    tx: Transaccion,
    contexto: ContextoDeEscuela,
    datos: DatosDePago,
  ): Promise<OperacionRegistrada> {
    const existente = await tx.operacion.findUnique({ where: { id: datos.operacionId } });
    if (existente) {
      return this.leer(tx, datos.operacionId, true);
    }
    const forma = await tx.escuela_forma_pago.findUnique({
      where: { escuela_id_forma_pago_id: { escuela_id: contexto.escuelaId, forma_pago_id: datos.formaPagoId } },
    });
    if (!forma?.habilitada) {
      throw new ReglaDeNegocioError('RN-11', 'La forma de pago no está habilitada en la escuela.');
    }
    // El uuid existe pero la seguridad por filas no deja verlo: es de otra escuela.
    throw new ConflictoError('El identificador de la operación ya fue usado.');
  }

  /** Lee la operación con sus pagos y recibos y la arma como respuesta. */
  private async leer(tx: Transaccion, operacionId: string, repetida: boolean): Promise<OperacionRegistrada> {
    const operacion = await tx.operacion.findUniqueOrThrow({
      where: { id: operacionId },
      include: { pago: { orderBy: { numero_parte: 'asc' }, include: { recibo: true } } },
    });
    return {
      repetida,
      operacion: {
        id: operacion.id,
        formaPagoId: operacion.forma_pago_id,
        importe: operacion.importe.toFixed(2),
        fechaPago: operacion.fecha_pago.toISOString().slice(0, 10),
        registradaEn: operacion.registrada_en.toISOString(),
        descripcion: operacion.descripcion,
        sinConexion: operacion.sin_conexion,
        estado: operacion.estado,
      },
      pagos: operacion.pago.map((pago) => {
        const recibo = pago.recibo.find((r) => r.estado === 'vigente') ?? null;
        return {
          id: pago.id.toString(),
          numeroParte: pago.numero_parte,
          alumnoId: pago.alumno_id.toString(),
          concepto: pago.concepto,
          importe: pago.importe.toFixed(2),
          estado: pago.estado,
          recibo: recibo && {
            id: recibo.id.toString(),
            numero: recibo.numero,
            emitidoEn: recibo.emitido_en.toISOString(),
            estado: recibo.estado,
          },
        };
      }),
    };
  }
}
