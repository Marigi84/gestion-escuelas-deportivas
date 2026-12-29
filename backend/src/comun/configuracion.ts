import { z } from 'zod';

/** Token de inyección de la configuración. */
export const CONFIGURACION = Symbol('CONFIGURACION');

/** Un valor vacío, como el de un secreto sin cargar en GitHub, es lo mismo que no tenerlo. */
const opcional = z.string().optional().transform((texto) => texto?.trim() || undefined);

/** El archivo JSON que da Google al crear la clave de una cuenta de servicio. Del resto de sus datos no hace falta ninguno. */
const cuentaDeGoogle = z.string().transform((texto, contexto) => {
  try {
    return z.object({ client_email: z.email(), private_key: z.string().includes('PRIVATE KEY') }).parse(JSON.parse(texto));
  } catch {
    contexto.addIssue({ code: 'custom', message: 'GOOGLE_CUENTA_DE_SERVICIO tiene que ser el archivo JSON completo de la clave que da Google.' });
    return z.NEVER;
  }
});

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
  RESEND_API_KEY: opcional,
  CORREO_REMITENTE: z.string().default('SportGestor <no-responder@sportgestor.com.ar>'),
  ARCHIVOS_ENDPOINT: opcional.pipe(z.url({ error: 'ARCHIVOS_ENDPOINT tiene que ser una dirección, con https://.' }).optional()),
  ARCHIVOS_DEPOSITO: opcional,
  ARCHIVOS_CLAVE_ID: opcional,
  ARCHIVOS_CLAVE: opcional,
  TAREAS_CLAVE: opcional.pipe(z.string().min(32, 'TAREAS_CLAVE tiene que tener 32 caracteres o más.').optional()),
  GOOGLE_CUENTA_DE_SERVICIO: opcional.pipe(cuentaDeGoogle.optional()),
  REGISTRO_ABIERTO: opcional.pipe(z.enum(['si', 'no'], { error: 'REGISTRO_ABIERTO tiene que ser si o no.' }).default('no')),
}).refine((datos) => datos.ENTORNO === 'local' || datos.URL_APP !== undefined, {
  error: 'Falta URL_APP: la dirección de la aplicación web, para los enlaces de los mails.',
}).refine((datos) => datos.ENTORNO !== 'produccion' || datos.RESEND_API_KEY !== undefined, {
  error: 'Falta RESEND_API_KEY: en producción hay que poder enviar los enlaces para la contraseña.',
}).refine((datos) => new Set([datos.ARCHIVOS_ENDPOINT, datos.ARCHIVOS_DEPOSITO, datos.ARCHIVOS_CLAVE_ID, datos.ARCHIVOS_CLAVE].map((dato) => dato === undefined)).size === 1, {
  error: 'ARCHIVOS_ENDPOINT, ARCHIVOS_DEPOSITO, ARCHIVOS_CLAVE_ID y ARCHIVOS_CLAVE van las cuatro o ninguna.',
});

/** Almacenamiento de archivos compatible con S3 (ADR-013): Backblaze B2, o SeaweedFS en desarrollo. */
export interface ConfiguracionDeArchivos {
  endpoint: string;
  deposito: string;
  claveId: string;
  clave: string;
}

export interface CuentaDeGoogle {
  /** Cada escuela comparte su planilla con esta dirección, solo para ver. */
  mail: string;
  clavePrivada: string;
}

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
  /** Sin esto no se pueden cargar archivos; el resto funciona igual. */
  archivos?: ConfiguracionDeArchivos;
  /** Cualquiera puede registrar su escuela (RN-41). Si no se indica, está cerrado. */
  registroAbierto?: boolean;
  /** La clave con la que GitHub Actions llama a las tareas programadas (ADR-016). Sin esto, se rechazan todas. */
  claveDeTareas?: string;
  /** La cuenta de servicio con la que se leen las planillas de las escuelas (RN-25). Sin esto no se pueden importar preinscripciones. */
  cuentaDeGoogle?: CuentaDeGoogle;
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
    registroAbierto: datos.REGISTRO_ABIERTO === 'si',
    urlDeLaApp: datos.URL_APP ?? 'http://localhost:5173',
    ...(datos.TAREAS_CLAVE === undefined ? {} : { claveDeTareas: datos.TAREAS_CLAVE }),
    ...(datos.GOOGLE_CUENTA_DE_SERVICIO === undefined
      ? {}
      : { cuentaDeGoogle: { mail: datos.GOOGLE_CUENTA_DE_SERVICIO.client_email, clavePrivada: datos.GOOGLE_CUENTA_DE_SERVICIO.private_key } }),
    ...(datos.RESEND_API_KEY === undefined ? {} : { correo: { clave: datos.RESEND_API_KEY, remitente: datos.CORREO_REMITENTE } }),
    ...(datos.ARCHIVOS_ENDPOINT && datos.ARCHIVOS_DEPOSITO && datos.ARCHIVOS_CLAVE_ID && datos.ARCHIVOS_CLAVE
      ? { archivos: { endpoint: datos.ARCHIVOS_ENDPOINT, deposito: datos.ARCHIVOS_DEPOSITO, claveId: datos.ARCHIVOS_CLAVE_ID, clave: datos.ARCHIVOS_CLAVE } }
      : {}),
  };
}
