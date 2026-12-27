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

const permanencia = z.object({
  fechaAlta: z.string(),
  fechaBaja: z.string().nullable().meta({ description: 'Nula si es la actual.' }),
  motivoBaja: z.string().nullable(),
});

export const esquemaDeFichaDeAlumno = z
  .object({
    ...fila,
    fechaNacimiento: z.string().meta({ description: 'AAAA-MM-DD.' }),
    domicilio: z.string(),
    escuelaAsiste: z.string().nullable(),
    observaciones: z.string().nullable(),
    tutores: z.array(z.object({ ...persona, parentesco: z.string(), telefono: z.string(), mail: z.string().nullable() })),
    hermanos: z.array(z.object({ ...persona, categoria, estado })).meta({ description: 'Los demás alumnos de su grupo familiar (RN-06).' }),
    permanencias: z.array(permanencia).meta({ description: 'Cada período en que estuvo activo, del último al primero (RN-35).' }),
    deuda: z.object({ total: z.string(), aFavor: z.string() }).meta({ description: 'Lo que debe por todo concepto (RN-32) y su saldo a favor (RN-63).' }),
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

/** Los datos obligatorios y opcionales de un alumno (RN-26). Los de salud van aparte. */
const datosDelAlumno = {
  dni,
  nombre: texto(60),
  apellido: texto(60),
  fechaNacimiento: z.iso.date('Escribí una fecha válida.').refine((fecha) => fecha >= '1900-01-01', 'Revisá el año de nacimiento.'),
  domicilio: texto(200),
  escuelaAsiste: texto(120).nullable(),
  observaciones: texto(1000).nullable(),
};

/** Corregir los datos de un alumno (`PUT /alumnos/{id}`). */
export const esquemaDeCambiosDeAlumno = z.strictObject(datosDelAlumno).meta({ id: 'CambiosDeAlumno' });

/** El alta directa (RN-28), con al menos un tutor (RN-26). */
export const esquemaDeAltaDeAlumno = z
  .strictObject({
    ...datosDelAlumno,
    tutores: z
      .array(esquemaDeTutorDelAlumno)
      .min(1, 'Agregá al menos un tutor.')
      .max(6, 'Se pueden cargar hasta 6 tutores.')
      .refine((tutores) => new Set(tutores.map((tutor) => tutor.dni)).size === tutores.length, 'Hay dos tutores con el mismo DNI.'),
    hermanoId: identificador.nullable().meta({ description: 'Un alumno de la escuela que es su hermano. Se suma a su grupo familiar.' }),
  })
  .meta({ id: 'AltaDeAlumno' });

export const esquemaDeBusquedaDeAlumno = z.strictObject({ dni }).meta({ id: 'BusquedaDeAlumno' });

export const esquemaDeAlumnoEncontrado = z
  .object({ alumno: z.object({ ...persona, estado }).nullable().meta({ description: 'Nulo si no hay ninguno con ese DNI en la escuela.' }) })
  .meta({ id: 'AlumnoEncontrado' });

export const esquemaDeBajaDeAlumno = z.strictObject({ motivo: texto(200) }).meta({ id: 'BajaDeAlumno' });

export const esquemaDeHermano = z.strictObject({ alumnoId: identificador }).meta({ id: 'Hermano' });

export type FiltroDeAlumnos = z.infer<typeof esquemaDeFiltroDeAlumnos>;
export type ListadoDeAlumnos = z.infer<typeof esquemaDeListadoDeAlumnos>;
export type Categorias = z.infer<typeof esquemaDeCategorias>;
export type FichaDeAlumno = z.infer<typeof esquemaDeFichaDeAlumno>;
export type TutorDelAlumno = z.infer<typeof esquemaDeTutorDelAlumno>;
export type CambiosDeAlumno = z.infer<typeof esquemaDeCambiosDeAlumno>;
export type AltaDeAlumno = z.infer<typeof esquemaDeAltaDeAlumno>;
export type BusquedaDeAlumno = z.infer<typeof esquemaDeBusquedaDeAlumno>;
export type AlumnoEncontrado = z.infer<typeof esquemaDeAlumnoEncontrado>;
export type BajaDeAlumno = z.infer<typeof esquemaDeBajaDeAlumno>;
export type Hermano = z.infer<typeof esquemaDeHermano>;
