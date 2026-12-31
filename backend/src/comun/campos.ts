import { z } from 'zod';

const TEXTO_OBLIGATORIO = 'Falta completar este dato.';

/** Un texto obligatorio, sin espacios de más, con el largo de su columna. */
export const texto = (largo: number): z.ZodString =>
  z.string().trim().min(1, TEXTO_OBLIGATORIO).max(largo, `Tiene que tener ${largo} caracteres o menos.`);

/** El mail de una persona o de una escuela. */
export const mail = z.string().trim().max(120, 'Tiene que tener 120 caracteres o menos.').pipe(z.email('El mail no es válido.'));

/** Datos de contacto de una escuela. Todos son opcionales: nulo es que no lo cargó. */
export const contacto = {
  telefono: texto(30).nullable(),
  mail: mail.nullable(),
  direccion: texto(200).nullable(),
};

/** Un DNI escrito con puntos o espacios, o sin ellos. Se guardan solo sus dígitos (RN-29). */
export const dni = z
  .string()
  .transform((escrito) => escrito.replace(/[.\s]/g, ''))
  .pipe(z.string().regex(/^\d{7,8}$/, 'El DNI tiene 7 u 8 números.'));

/** Un identificador en el cuerpo de un pedido. Viajan como texto (ADR-014). */
export const identificador = z.string().regex(/^[1-9]\d{0,17}$/, 'No es un identificador válido.');

/** Pasa un importe en texto ("1250.5") a centavos enteros (125050n), sin decimales binarios. */
export function centavos(importeEnTexto: string): bigint {
  const [enteros = '0', decimales = ''] = importeEnTexto.split('.');
  return BigInt(enteros) * 100n + BigInt(decimales.padEnd(2, '0'));
}

const FORMATO_DE_IMPORTE = /^\d{1,10}(\.\d{1,2})?$/;
const ERROR_DE_IMPORTE = 'El importe tiene que ser un número positivo con hasta dos decimales.';

/** Importe como texto con hasta dos decimales, por ejemplo "12500.00" (ADR-014). */
export const importe = z
  .string({ error: 'El importe tiene que ser un texto como "12500.00".' })
  .regex(FORMATO_DE_IMPORTE, ERROR_DE_IMPORTE)
  .refine((valor) => centavos(valor) > 0n, 'El importe tiene que ser mayor que cero.');

/** Como `importe`, pero también puede ser cero. */
export const importeOCero = z.string({ error: 'El importe tiene que ser un texto como "12500.00".' }).regex(FORMATO_DE_IMPORTE, ERROR_DE_IMPORTE);

/** Una fecha de calendario, por ejemplo "2027-03-10". */
export const fecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha tiene que tener el formato AAAA-MM-DD.')
  .refine((valor) => {
    const fechaCompleta = new Date(`${valor}T00:00:00Z`);
    return !Number.isNaN(fechaCompleta.getTime()) && fechaCompleta.toISOString().startsWith(valor);
  }, 'La fecha no existe.');
