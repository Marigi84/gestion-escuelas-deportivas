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
export interface SesionActual {
  usuario: string;
  rol: 'admin' | 'tutor' | 'superadmin';
  escuela: { codigo: string; nombre: string } | null;
  debeCambiarContrasena: boolean;
}

/**
 * PROVISORIO hasta el inicio de sesión (#49): la sesión del administrador de la escuela de los datos ficticios
 * (V100), la misma que usa `contextoProvisorio`. Solo se responde con SESION_DE_DEMOSTRACION=si.
 */
export function sesionDeDemostracion(): SesionActual {
  return {
    usuario: 'Administración de prueba',
    rol: 'admin',
    escuela: { codigo: 'escuela-demo', nombre: 'Escuela Deportiva Demo' },
    debeCambiarContrasena: false,
  };
}
