import { z } from 'zod';
import { fecha, importe } from '../comun/campos.js';

/** Los conceptos válidos de un pago (restricción ck_pago_concepto de V2, RN-14). */
export const CONCEPTOS = ['cuotas', 'evento', 'indumentaria'] as const;

/** Identificador numérico que viaja como texto o como número y se usa como bigint. */
const identificador = z
  .union([z.number().int().positive(), z.string().regex(/^[1-9]\d{0,17}$/)])
  .transform((valor) => BigInt(valor));

/** Una parte de la operación: lo que se paga por un alumno en un concepto (RN-16). */
export const esquemaDeParte = z.object({
  alumnoId: identificador,
  concepto: z.enum(CONCEPTOS, { error: `El concepto tiene que ser ${CONCEPTOS.join(', ')}.` }),
  importe,
});

/** Datos de `POST /pagos`. El `operacionId` lo genera el dispositivo (ADR-012, RNF-15). */
export const esquemaDePago = z
  .object({
    operacionId: z.uuid({ error: 'operacionId tiene que ser un uuid.' }),
    formaPagoId: z.number().int().positive(),
    fechaPago: fecha,
    importe,
    descripcion: z.string().trim().max(200).optional(),
    sinConexion: z.boolean(),
    /** Hora del dispositivo al cargar el pago sin conexión (ADR-012). Va a la auditoría. */
    cargadoEn: z.iso.datetime({ offset: true, error: 'cargadoEn tiene que ser una fecha y hora ISO 8601.' }).optional(),
    partes: z.array(esquemaDeParte).min(1, 'Falta al menos una parte.').max(50, 'Son demasiadas partes.'),
  })
  .meta({ id: 'PagoNuevo' });

export type DatosDePago = z.output<typeof esquemaDePago>;

const esquemaDeRecibo = z
  .object({ id: z.string(), numero: z.number().int(), emitidoEn: z.string(), estado: z.string() })
  .meta({ id: 'ReciboRegistrado' });

const esquemaDePagoRegistrado = z
  .object({
    id: z.string(),
    numeroParte: z.number().int(),
    alumnoId: z.string(),
    concepto: z.string(),
    importe: z.string(),
    estado: z.string(),
    recibo: esquemaDeRecibo.nullable(),
  })
  .meta({ id: 'PagoRegistrado' });

/** Lo que responde `POST /pagos`. */
export const esquemaDeOperacionRegistrada = z
  .object({
    repetida: z.boolean().meta({
      description: '`true` si el `operacionId` ya existía: se devuelve lo guardado y no se crea nada (RNF-15).',
    }),
    operacion: z.object({
      id: z.string(),
      formaPagoId: z.number().int(),
      importe: z.string(),
      fechaPago: z.string(),
      registradaEn: z.string(),
      descripcion: z.string().nullable(),
      sinConexion: z.boolean(),
      estado: z.string(),
    }),
    pagos: z.array(esquemaDePagoRegistrado),
  })
  .meta({ id: 'OperacionRegistrada' });

export type OperacionRegistrada = z.infer<typeof esquemaDeOperacionRegistrada>;
