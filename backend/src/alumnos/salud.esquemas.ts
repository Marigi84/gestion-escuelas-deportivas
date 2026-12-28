import { z } from 'zod';
import { texto } from '../comun/campos.js';

const datos = { alergias: texto(1000).nullable(), condicionesMedicas: texto(1000).nullable() };

/** Guardar alergias y condiciones médicas (`PUT /alumnos/{id}/salud`). El apto médico va aparte. */
export const esquemaDeCambiosDeSalud = z.strictObject(datos).meta({ id: 'CambiosDeSalud' });

export const esquemaDeSaludDelAlumno = z
  .object({ alergias: z.string().nullable(), condicionesMedicas: z.string().nullable(), tieneAptoMedico: z.boolean() })
  .meta({ id: 'SaludDelAlumno' });

export const esquemaDeEnlaceAlApto = z.object({ enlace: z.string().meta({ description: 'Vence a los 5 minutos.' }) }).meta({ id: 'EnlaceAlApto' });

export type CambiosDeSalud = z.infer<typeof esquemaDeCambiosDeSalud>;
export type SaludDelAlumno = z.infer<typeof esquemaDeSaludDelAlumno>;
export type EnlaceAlApto = z.infer<typeof esquemaDeEnlaceAlApto>;
