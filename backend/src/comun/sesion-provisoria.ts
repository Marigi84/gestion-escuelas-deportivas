import { z } from 'zod';
import type { ContextoDeEscuela } from './base-de-datos.js';
import type { Configuracion } from './configuracion.js';
import { NoAutenticadoError } from './errores.js';

/**
 * PROVISORIO hasta el inicio de sesión (ADR-011): escuela 1 y su administrador de los datos
 * ficticios. Se usa solo fuera de producción; en producción responde 401.
 * Lo comparten los endpoints que todavía no tienen sesión (pagos y copia de la escuela).
 */
export function contextoProvisorio(configuracion: Configuracion): ContextoDeEscuela {
  if (configuracion.entorno === 'produccion') throw new NoAutenticadoError();
  return { escuelaId: 1n, usuarioId: 2n };
}

/** La sesión actual como la devuelve `GET /api/v1/sesion` (api.md). */
export const esquemaDeSesion = z
  .object({
    usuario: z.string(),
    rol: z.enum(['admin', 'tutor', 'superadmin']),
    escuela: z
      .object({
        codigo: z.string(),
        nombre: z.string(),
        color: z.string().nullable().meta({ description: 'Color principal, por ejemplo #3D982C. Nulo: la escuela no eligió el suyo.' }),
        escudo: z.string().nullable().meta({ description: 'Dirección de la imagen del escudo. Nulo: la escuela no lo cargó.' }),
      })
      .nullable()
      .meta({ description: 'La escuela activa: la elegida por el administrador o la del portal por el que entró el tutor.' }),
    debeCambiarContrasena: z.boolean(),
  })
  .meta({ id: 'Sesion' });

export type SesionActual = z.infer<typeof esquemaDeSesion>;

/**
 * PROVISORIO hasta el inicio de sesión (#49): la sesión del administrador de la escuela de los datos ficticios
 * (V100), la misma que usa `contextoProvisorio`. Solo se responde con SESION_DE_DEMOSTRACION=si.
 */
export function sesionDeDemostracion(escuela: NonNullable<SesionActual['escuela']>): SesionActual {
  return {
    usuario: 'Administración de prueba',
    rol: 'admin',
    escuela,
    debeCambiarContrasena: false,
  };
}
