import { z } from 'zod';
import { contacto, texto } from '../comun/campos.js';

const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'El color tiene que ser como #3D982C.').transform((valor) => valor.toUpperCase());
const porcentaje = z.number('Tiene que ser un número.').multipleOf(0.01, 'El porcentaje puede tener hasta dos decimales.').max(100, 'El porcentaje no puede pasar de 100.');
const dia = z.number('Tiene que ser un número.').int('Tiene que ser un día del mes.').min(1, 'El día tiene que estar entre 1 y 31.').max(31, 'El día tiene que estar entre 1 y 31.');

/** Datos de contacto y colores (`PUT /escuela`). */
export const esquemaDeDatosDeEscuela = z
  .strictObject({
    nombre: texto(120),
    ...contacto,
    colorPrimario: color.nullable(),
    colorSecundario: color.nullable(),
  })
  .meta({ id: 'DatosDeEscuela' });

const esquemaDeRecargo = z.strictObject({
  porcentaje: porcentaje.positive('El porcentaje del recargo tiene que ser mayor que cero.'),
  dia: dia.nullable().meta({ description: 'Desde qué día del mes se aplica. Nulo: al vencer, el día siguiente al vencimiento.' }),
});

/** Lo que se propone al abrir cada mes (`PUT /escuela/cobro`, RN-05, RN-06, RN-08 y RN-09). */
export const esquemaDeReglasDeCobro = z
  .strictObject({
    diaVencimiento: dia,
    descuentoHermanos: porcentaje.min(0, 'El descuento no puede ser negativo.'),
    recargos: z.array(esquemaDeRecargo).min(1, 'Falta el recargo.').max(2, 'Se pueden definir hasta dos recargos.').meta({ description: 'Uno o dos escalones, en orden.' }),
  })
  .meta({ id: 'ReglasDeCobro' });

/** La configuración completa (`GET /escuela`). */
export const esquemaDeEscuela = z
  .object({
    codigo: z.string().meta({ description: 'Va en la dirección del portal y del sitio. No cambia.' }),
    nombre: z.string(),
    telefono: z.string().nullable(),
    mail: z.string().nullable(),
    direccion: z.string().nullable(),
    colorPrimario: z.string().nullable(),
    colorSecundario: z.string().nullable(),
    escudo: z.string().nullable().meta({ description: 'Dirección de la imagen, dentro de la API.' }),
    diaVencimiento: z.number().int(),
    descuentoHermanos: z.number(),
    recargos: z.array(z.object({ porcentaje: z.number(), dia: z.number().int().nullable() })),
  })
  .meta({ id: 'Escuela' });

export const esquemaDeDisciplinas = z
  .object({ disciplinas: z.array(z.object({ id: z.number().int(), nombre: z.string(), ofrecida: z.boolean() })) })
  .meta({ id: 'Disciplinas' });

export const esquemaDeDisciplinasElegidas = z
  .strictObject({ disciplinas: z.array(z.number().int().positive()).max(100) })
  .meta({ id: 'DisciplinasElegidas' });

export const esquemaDeFormasDePago = z
  .object({ formasPago: z.array(z.object({ id: z.number().int(), nombre: z.string(), habilitada: z.boolean() })) })
  .meta({ id: 'FormasDePago' });

export const esquemaDeHabilitacion = z.strictObject({ habilitada: z.boolean() }).meta({ id: 'Habilitacion' });

export type DatosDeEscuela = z.infer<typeof esquemaDeDatosDeEscuela>;
export type ReglasDeCobro = z.infer<typeof esquemaDeReglasDeCobro>;
export type Escuela = z.infer<typeof esquemaDeEscuela>;
export type Disciplinas = z.infer<typeof esquemaDeDisciplinas>;
export type DisciplinasElegidas = z.infer<typeof esquemaDeDisciplinasElegidas>;
export type FormasDePago = z.infer<typeof esquemaDeFormasDePago>;
export type Habilitacion = z.infer<typeof esquemaDeHabilitacion>;
