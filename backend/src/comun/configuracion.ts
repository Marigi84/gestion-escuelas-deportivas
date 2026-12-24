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
  URL_APP: z.url({ error: 'URL_APP tiene que ser la dirección de la aplicación web, por ejemplo https://app.sportgestor.com.ar.' }).optional(),
  RESEND_API_KEY: z.string().optional().transform((clave) => clave?.trim() || undefined),
  CORREO_REMITENTE: z.string().default('SportGestor <no-responder@sportgestor.com.ar>'),
}).refine((datos) => datos.ENTORNO === 'local' || datos.URL_APP !== undefined, {
  error: 'Falta URL_APP: la dirección de la aplicación web, para los enlaces de los mails.',
}).refine((datos) => datos.ENTORNO !== 'produccion' || datos.RESEND_API_KEY !== undefined, {
  error: 'Falta RESEND_API_KEY: en producción hay que poder enviar los enlaces para la contraseña.',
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
  /** Dirección de la aplicación web, para los enlaces de los mails. */
  urlDeLaApp: string;
  /** Servicio de correo (Resend). Sin esto no se envía nada; en desarrollo, el mail se muestra en la consola. */
  correo?: { clave: string; remitente: string };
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
    urlDeLaApp: datos.URL_APP ?? 'http://localhost:5173',
    ...(datos.RESEND_API_KEY === undefined ? {} : { correo: { clave: datos.RESEND_API_KEY, remitente: datos.CORREO_REMITENTE } }),
  };
}
