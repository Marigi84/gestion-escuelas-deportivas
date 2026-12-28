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
