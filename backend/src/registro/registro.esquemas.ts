import { z } from 'zod';
import { esquemaDeAdministradorNuevo } from '../administradores/administradores.esquemas.js';
import { texto } from '../comun/campos.js';

/** Registrar una escuela sin tener cuenta (`POST /publico/escuelas`, RN-41). */
export const esquemaDeRegistro = z.strictObject({ nombre: texto(120), administrador: esquemaDeAdministradorNuevo }).meta({ id: 'RegistroDeEscuela' });

export const esquemaDeEstadoDelRegistro = z
  .object({ abierto: z.boolean().meta({ description: 'Falso: por ahora no se pueden registrar escuelas.' }) })
  .meta({ id: 'EstadoDelRegistro' });

export type RegistroDeEscuela = z.infer<typeof esquemaDeRegistro>;
export type EstadoDelRegistro = z.infer<typeof esquemaDeEstadoDelRegistro>;
