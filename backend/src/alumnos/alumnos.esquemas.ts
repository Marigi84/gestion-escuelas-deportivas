import { z } from 'zod';
import { textoDeBusqueda } from '../comun/busqueda.js';
import { dni, identificador, mail, texto } from '../comun/campos.js';
import { esquemaDePagina, esquemaDePaginacion } from '../comun/paginacion.js';

const estado = z.enum(['activo', 'baja'], { error: 'El estado tiene que ser activo o baja.' });
const categoria = z.number().int().meta({ description: 'El año de nacimiento (RN-36).' });

export const esquemaDeFiltroDeAlumnos = esquemaDePaginacion.extend({
  estado: estado.optional(),
  categoria: z.coerce.number({ error: 'La categoría es un año.' }).int().min(1900, 'La categoría es un año.').max(2200, 'La categoría es un año.').optional(),
  texto: textoDeBusqueda,
});

const persona = { id: z.string(), nombre: z.string(), apellido: z.string() };

const fila = {
  ...persona,
  dni: z.string(),
  categoria,
  estado,
};

/** Nunca lleva datos de salud ni dice si los hay (RNF-10). */
export const esquemaDeListadoDeAlumnos = esquemaDePagina(z.object({ ...fila, tutores: z.array(z.object(persona)) })).meta({ id: 'ListadoDeAlumnos' });

export const esquemaDeCategorias = z
  .object({ categorias: z.array(z.object({ categoria, activos: z.number().int() })).meta({ description: 'De la más grande a la más chica en edad. También las que solo tienen dados de baja.' }) })
  .meta({ id: 'Categorias' });

export const esquemaDeFichaDeAlumno = z
  .object({
    ...fila,
    fechaNacimiento: z.string().meta({ description: 'AAAA-MM-DD.' }),
    domicilio: z.string(),
    escuelaAsiste: z.string().nullable(),
    observaciones: z.string().nullable(),
    tutores: z.array(z.object({ ...persona, parentesco: z.string(), telefono: z.string(), mail: z.string().nullable() })),
    hermanos: z.array(z.object({ ...persona, categoria, estado })).meta({ description: 'Los demás alumnos de su grupo familiar (RN-06).' }),
  })
  .meta({ id: 'FichaDeAlumno' });

/** Vincular un tutor (RN-29): `datos` va solo si no hay nadie con ese DNI en la plataforma. */
export const esquemaDeTutorDelAlumno = z
  .strictObject({
    dni,
    parentesco: texto(30),
    datos: z
      .strictObject({ nombre: texto(60), apellido: texto(60), telefono: texto(30), mail: mail.nullable(), telefonoEmergencia: texto(30).nullable() })
      .nullable()
      .meta({ description: 'Nulo para vincular a quien ya existe, después de confirmar quién es.' }),
  })
  .meta({ id: 'TutorDelAlumno' });

export const esquemaDeHermano = z.strictObject({ alumnoId: identificador }).meta({ id: 'Hermano' });

export type FiltroDeAlumnos = z.infer<typeof esquemaDeFiltroDeAlumnos>;
export type ListadoDeAlumnos = z.infer<typeof esquemaDeListadoDeAlumnos>;
export type Categorias = z.infer<typeof esquemaDeCategorias>;
export type FichaDeAlumno = z.infer<typeof esquemaDeFichaDeAlumno>;
export type TutorDelAlumno = z.infer<typeof esquemaDeTutorDelAlumno>;
export type Hermano = z.infer<typeof esquemaDeHermano>;
