import { z } from 'zod';
import { textoDeBusqueda } from '../comun/busqueda.js';
import { dni, mail, texto } from '../comun/campos.js';
import { esquemaDePagina, esquemaDePaginacion } from '../comun/paginacion.js';

export const esquemaDeFiltroDeTutores = esquemaDePaginacion.extend({ texto: textoDeBusqueda });

const tutor = {
  id: z.string(),
  dni: z.string(),
  nombre: z.string(),
  apellido: z.string(),
  telefono: z.string(),
  mail: z.string().nullable(),
};
const alumno = { id: z.string(), nombre: z.string(), apellido: z.string() };

export const esquemaDeListadoDeTutores = esquemaDePagina(z.object({ ...tutor, alumnos: z.array(z.object(alumno)) })).meta({ id: 'ListadoDeTutores' });

export const esquemaDeFichaDeTutor = z
  .object({
    ...tutor,
    telefonoEmergencia: z.string().nullable(),
    alumnos: z.array(z.object({ ...alumno, parentesco: z.string(), estado: z.enum(['activo', 'baja']) })).meta({ description: 'Solo los de esta escuela.' }),
  })
  .meta({ id: 'FichaDeTutor' });

/** Corregir los datos de un tutor (`PUT /tutores/{id}`). El DNI no se cambia: es su usuario del portal (RN-45). */
export const esquemaDeCambiosDeTutor = z
  .strictObject({ nombre: texto(60), apellido: texto(60), telefono: texto(30), mail: mail.nullable(), telefonoEmergencia: texto(30).nullable() })
  .meta({ id: 'CambiosDeTutor' });

export const esquemaDeBusquedaPorDni = z.strictObject({ dni }).meta({ id: 'BusquedaPorDni' });

export const esquemaDeIdentidadDeTutor = z
  .object({
    tutor: z
      .object({ nombre: z.string(), apellido: z.string(), enLaEscuela: z.boolean().meta({ description: 'Ya es tutor de algún alumno de esta escuela.' }) })
      .nullable()
      .meta({ description: 'Nulo si no hay nadie con ese DNI. Si es de otra escuela, no se da ningún otro dato (RN-29).' }),
  })
  .meta({ id: 'IdentidadDeTutor' });

export type FiltroDeTutores = z.infer<typeof esquemaDeFiltroDeTutores>;
export type ListadoDeTutores = z.infer<typeof esquemaDeListadoDeTutores>;
export type FichaDeTutor = z.infer<typeof esquemaDeFichaDeTutor>;
export type CambiosDeTutor = z.infer<typeof esquemaDeCambiosDeTutor>;
export type BusquedaPorDni = z.infer<typeof esquemaDeBusquedaPorDni>;
export type IdentidadDeTutor = z.infer<typeof esquemaDeIdentidadDeTutor>;
