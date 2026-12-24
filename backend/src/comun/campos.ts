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
