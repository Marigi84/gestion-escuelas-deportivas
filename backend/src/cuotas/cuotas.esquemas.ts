import { z } from 'zod';
import { textoDeBusqueda } from '../comun/busqueda.js';
import { fecha, identificador, importe, importeOCero, texto } from '../comun/campos.js';
import { esquemaDePagina, esquemaDePaginacion } from '../comun/paginacion.js';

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
    anulaciones: z
      .array(z.object({ por: z.string().nullable(), en: z.string(), motivo: z.string() }))
      .meta({ description: 'Las veces que se anuló su apertura, de la última a la primera (RN-61).' }),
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

/** El motivo de una anulación, una condonación o un ajuste. Queda en el historial. */
export const esquemaDeMotivo = z.strictObject({ motivo: texto(200) }).meta({ id: 'Motivo' });

const periodoElegido = z.string().regex(/^(20[2-9]\d|2100)-(0[1-9]|1[0-2])$/, 'El mes tiene que tener el formato AAAA-MM.');
const persona = z.object({ id: z.string(), nombre: z.string(), apellido: z.string() });

/** Los alumnos activos que no tienen cuota de un mes abierto (`GET /meses/{periodo}/alumnos-sin-cuota`, RN-30). */
export const esquemaDeAlumnosSinCuota = z
  .object({
    alumnos: z.array(
      persona.extend({
        importeSugerido: pesos.meta({ description: 'El monto del mes, con el descuento por hermanos si le corresponde.' }),
        anulada: z.boolean().meta({ description: 'Tuvo una cuota de este mes y se anuló a mano.' }),
      }),
    ),
  })
  .meta({ id: 'AlumnosSinCuota' });

/** `por_vencer` y `vencida` deben algo; `pagada` no debe nada, ni de recargos. */
const estadoDeCuota = z.enum(['por_vencer', 'vencida', 'pagada', 'anulada']);

export const esquemaDeFiltroDeCuotas = esquemaDePaginacion.extend({ texto: textoDeBusqueda, periodo: periodoElegido.optional(), estado: estadoDeCuota.optional() });

const cuota = {
  id: z.string(),
  alumno: persona,
  periodo,
  fechaVencimiento: dia,
  estado: estadoDeCuota,
  importe: pesos.meta({ description: 'Con el descuento y los ajustes, sin los recargos.' }),
  recargo: pesos.meta({ description: 'La suma de sus recargos vigentes.' }),
  pagado: pesos,
  saldo: pesos.meta({ description: 'Lo que falta pagar, con los recargos.' }),
};

export const esquemaDeListadoDeCuotas = esquemaDePagina(z.object(cuota)).meta({ id: 'ListadoDeCuotas' });

const quien = z.string().nullable().meta({ description: 'Quién lo hizo.' });

export const esquemaDeCuota = z
  .object({
    ...cuota,
    monto: pesos.meta({ description: 'El que tenía al generarse, sin el descuento.' }),
    descuento: z.number().meta({ description: 'Porcentaje por hermanos.' }),
    generadaEn: z.string(),
    anulacion: z.object({ por: quien, en: z.string(), motivo: z.string() }).nullable(),
    ajustes: z.array(z.object({ id: z.string(), importeAnterior: pesos, importeNuevo: pesos, motivo: z.string(), por: quien, en: z.string() })),
    recargos: z.array(
      z.object({
        id: z.string(),
        porcentaje: z.number(),
        importe: pesos,
        pagado: pesos,
        fechaAplicacion: dia,
        estado: z.enum(['vigente', 'condonado', 'anulado']),
        cierre: z.object({ por: quien, en: z.string(), motivo: z.string() }).nullable(),
      }),
    ),
    pagos: z
      .array(z.object({ id: z.string(), fecha: dia, formaDePago: z.string(), importe: pesos, deRecargo: z.boolean() }))
      .meta({ description: 'Las partes de cada pago que cancelan esta cuota y sus recargos.' }),
  })
  .meta({ id: 'Cuota' });

export const esquemaDeCuotaNueva = z.strictObject({ periodo: periodoElegido, alumnoId: identificador, importe }).meta({ id: 'CuotaNueva' });

export const esquemaDeAjuste = z
  .strictObject({
    importeAnterior: importeOCero.meta({ description: 'El que se mostró. Si cambió mientras tanto, responde 409.' }),
    importeNuevo: importeOCero,
    motivo: texto(200),
  })
  .meta({ id: 'AjusteDeCuota' });

export type Motivo = z.infer<typeof esquemaDeMotivo>;
export type AlumnosSinCuota = z.infer<typeof esquemaDeAlumnosSinCuota>;
export type FiltroDeCuotas = z.infer<typeof esquemaDeFiltroDeCuotas>;
export type ListadoDeCuotas = z.infer<typeof esquemaDeListadoDeCuotas>;
export type Cuota = z.infer<typeof esquemaDeCuota>;
export type CuotaNueva = z.infer<typeof esquemaDeCuotaNueva>;
export type Ajuste = z.infer<typeof esquemaDeAjuste>;
export type Montos = z.infer<typeof esquemaDeMontos>;
export type MontoNuevo = z.infer<typeof esquemaDeMontoNuevo>;
export type Meses = z.infer<typeof esquemaDeMeses>;
export type Mes = z.infer<typeof esquemaDeMes>;
export type Apertura = z.infer<typeof esquemaDeApertura>;
