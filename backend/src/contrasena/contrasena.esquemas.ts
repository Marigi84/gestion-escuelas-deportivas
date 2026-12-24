import { z } from 'zod';

const TEXTO_OBLIGATORIO = 'Falta completar este dato.';
export const LARGO_MINIMO = 8;
/** BCrypt ignora lo que pasa de 72 bytes: se rechaza para no aceptar después una contraseña distinta. */
const BYTES_MAXIMOS = 72;

const contrasenaNueva = z
  .string()
  .min(LARGO_MINIMO, `La contraseña tiene que tener ${LARGO_MINIMO} caracteres o más.`)
  .refine((texto) => Buffer.byteLength(texto) <= BYTES_MAXIMOS, 'La contraseña es demasiado larga.');

/** Pedir el enlace para restablecer la contraseña (`POST /publico/restablecimientos-contrasena`). */
export const esquemaDePedidoDeEnlace = z
  .strictObject({ mail: z.string().trim().min(1, TEXTO_OBLIGATORIO).max(120) })
  .meta({ id: 'PedidoDeEnlace' });

/** Fijar la contraseña con el enlace (`PUT /publico/restablecimientos-contrasena/{token}`). */
export const esquemaDeContrasenaNueva = z.strictObject({ contrasena: contrasenaNueva }).meta({ id: 'ContrasenaNueva' });

/** Cambiar la contraseña propia (`PUT /sesion/contrasena`). */
export const esquemaDeCambioDeContrasena = z
  .strictObject({ actual: z.string().min(1, TEXTO_OBLIGATORIO).max(200), nueva: contrasenaNueva })
  .meta({ id: 'CambioDeContrasena' });

export type PedidoDeEnlace = z.infer<typeof esquemaDePedidoDeEnlace>;
export type ContrasenaNueva = z.infer<typeof esquemaDeContrasenaNueva>;
export type CambioDeContrasena = z.infer<typeof esquemaDeCambioDeContrasena>;
