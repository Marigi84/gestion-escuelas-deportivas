import { z } from 'zod';

/** Token de inyección de la configuración. */
export const CONFIGURACION = Symbol('CONFIGURACION');

const esquema = z.object({
  ENTORNO: z.enum(['local', 'prueba', 'produccion'], {
    error: 'ENTORNO tiene que ser local, prueba o produccion.',
  }),
  DATABASE_URL: z
    .string({ error: 'Falta DATABASE_URL: la dirección de la base para el usuario gestion_app.' })
    .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL tiene que empezar con postgresql://.'),
  ORIGENES_PERMITIDOS: z
    .string()
    .optional()
    .transform((texto) => (texto ?? '').split(',').map((origen) => origen.trim()).filter((origen) => origen !== ''))
    .pipe(z.array(z.url({ error: 'ORIGENES_PERMITIDOS tiene que ser una lista de direcciones separadas por comas.' }))),
});

export interface Configuracion {
  entorno: 'local' | 'prueba' | 'produccion';
  /** Conexión como gestion_app, que no puede saltear la seguridad por filas (ADR-006). */
  urlBaseDeDatos: string;
  /**
   * Direcciones de la aplicación web que pueden llamar a la API desde otro subdominio, con la cookie
   * (por ejemplo https://app.sportgestor.com.ar). Vacío: la API no habilita CORS.
   */
  origenesPermitidos?: readonly string[];
}

/**
 * Lee la configuración de las variables de entorno. Si falta alguna o no es válida, la aplicación
 * no arranca y el error dice cuál es. No hay valores por defecto para las credenciales.
 */
export function leerConfiguracion(entorno: NodeJS.ProcessEnv): Configuracion {
  const resultado = esquema.safeParse(entorno);
  if (!resultado.success) {
    const problemas = resultado.error.issues.map((problema) => `- ${problema.message}`).join('\n');
    throw new Error(`La configuración no es válida:\n${problemas}`);
  }
  const datos = resultado.data;
  return {
    entorno: datos.ENTORNO,
    urlBaseDeDatos: datos.DATABASE_URL,
    origenesPermitidos: datos.ORIGENES_PERMITIDOS,
  };
}
