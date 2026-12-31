import { z } from 'zod';
import { fecha, importe } from '../comun/campos.js';

const pesos = z.string().meta({ description: 'Importe con dos decimales, por ejemplo "30000.00".' });
const dia = z.string().meta({ description: 'AAAA-MM-DD.' });

/** El historial de montos (`GET /montos-cuota`, RN-01 y RN-02). */
export const esquemaDeMontos = z
  .object({
    montos: z.array(
      z.object({
        id: z.string(),
        monto: pesos,
        fechaDesde: dia,
        estado: z.enum(['futuro', 'vigente', 'anterior']).meta({ description: 'Vigente es el que rige hoy.' }),
      }),
    ),
  })
  .meta({ id: 'MontosDeCuota' });

export const esquemaDeMontoNuevo = z.strictObject({ monto: importe, fechaDesde: fecha }).meta({ id: 'MontoNuevo' });

const estadoDelMes = z.enum(['sin_abrir', 'abierto', 'anulado', 'sin_cobro']);
const periodo = z.string().meta({ description: 'AAAA-MM.' });
const puedeAbrirse = z.boolean().meta({ description: 'Es el mes en curso y no está abierto ni marcado como sin cobro (RN-03).' });

/** Los doce meses de un año (`GET /meses`). */
export const esquemaDeMeses = z
  .object({
    anio: z.number().int(),
    mesEnCurso: periodo,
    meses: z.array(z.object({ periodo, estado: estadoDelMes, puedeAbrirse, monto: pesos.nullable(), fechaVencimiento: dia.nullable() })),
  })
  .meta({ id: 'MesesDelAnio' });

export const esquemaDeAnio = z.object({ anio: z.coerce.number().int().min(2020).max(2100).optional() });

/** Un mes: lo que se fijó al abrirlo o, si todavía no se abrió, lo que se propone (`GET /meses/{periodo}`). */
export const esquemaDeMes = z
  .object({
    periodo,
    estado: estadoDelMes,
    puedeAbrirse,
    monto: pesos.nullable().meta({ description: 'Nulo si la escuela todavía no cargó ningún monto o el mes no se cobra.' }),
    fechaVencimiento: dia.nullable(),
    recargos: z.array(
      z.object({ porcentaje: z.number(), alVencer: z.boolean().meta({ description: 'Se aplica el día siguiente al vencimiento.' }), fechaAplicacion: dia }),
    ),
    descuentoHermanos: z.number().meta({ description: 'Porcentaje (RN-06).' }),
    abiertoEn: z.string().nullable(),
    abiertoPor: z.string().nullable(),
    resumen: z
      .object({
        cuotas: z.number().int(),
        conDescuento: z.number().int(),
        conSaldoAFavor: z.number().int().meta({ description: 'Alumnos a los que se les descuenta un saldo a favor (RN-15).' }),
      })
      .meta({ description: 'Las cuotas del mes o, si no se abrió, las que se generarían ahora.' }),
  })
  .meta({ id: 'Mes' });

/** Las condiciones que confirma el administrador (`POST /meses/{periodo}/apertura`, CU-10). */
export const esquemaDeApertura = z
  .strictObject({
    monto: importe,
    montoPropuesto: importe.nullable().meta({ description: 'El monto de la escuela que se mostró al proponer. Si cambió mientras tanto, responde 409.' }),
    esMontoNuevo: z.boolean().meta({ description: 'Además lo registra como el monto de la escuela desde hoy (RN-02).' }),
    fechaVencimiento: fecha,
    recargos: z
      .array(
        z.strictObject({
          porcentaje: z
            .number('Tiene que ser un número.')
            .multipleOf(0.01, 'El porcentaje puede tener hasta dos decimales.')
            .positive('El porcentaje del recargo tiene que ser mayor que cero.')
            .max(100, 'El porcentaje no puede pasar de 100.'),
          fechaAplicacion: fecha.nullable().meta({ description: 'Nula: al vencer, el día siguiente al vencimiento.' }),
        }),
      )
      .min(1, 'Falta el recargo.')
      .max(2, 'Se pueden definir hasta dos recargos.')
      .meta({ description: 'Uno o dos escalones, en orden.' }),
  })
  .meta({ id: 'AperturaDelMes' });

export type Montos = z.infer<typeof esquemaDeMontos>;
export type MontoNuevo = z.infer<typeof esquemaDeMontoNuevo>;
export type Meses = z.infer<typeof esquemaDeMeses>;
export type Mes = z.infer<typeof esquemaDeMes>;
export type Apertura = z.infer<typeof esquemaDeApertura>;
