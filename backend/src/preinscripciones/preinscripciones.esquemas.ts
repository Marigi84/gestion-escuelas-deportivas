import { z } from 'zod';
import { esquemaDeCambiosDeAlumno } from '../alumnos/alumnos.esquemas.js';
import { esquemaDeCambiosDeSalud } from '../alumnos/salud.esquemas.js';
import { dni, identificador, mail, texto } from '../comun/campos.js';
import { esquemaDePagina, esquemaDePaginacion } from '../comun/paginacion.js';

const estado = z.enum(['pendiente', 'aprobada', 'rechazada'], { error: 'El estado tiene que ser pendiente, aprobada o rechazada.' });

/** Una columna vacía del formulario llega como nula. */
const tutor = z.strictObject({
  dni,
  nombre: texto(60),
  apellido: texto(60),
  parentesco: texto(30),
  telefono: texto(30),
  mail: mail.nullable(),
  telefonoEmergencia: texto(30).nullable(),
});

/** Lo que contestó la familia (RN-26). Es lo que se guarda en `preinscripcion.datos` y lo que se corrige con `PUT`. */
export const esquemaDeDatosDePreinscripcion = z
  .strictObject({
    alumno: esquemaDeCambiosDeAlumno.omit({ observaciones: true }),
    salud: esquemaDeCambiosDeSalud.clone(),
    tutores: z
      .array(tutor)
      .min(1, 'Tiene que haber al menos un tutor.')
      .max(6, 'Se pueden cargar hasta 6 tutores.')
      .refine((tutores) => new Set(tutores.map((uno) => uno.dni)).size === tutores.length, 'Los dos tutores tienen el mismo DNI.'),
  })
  .meta({ id: 'DatosDePreinscripcion' });

export const esquemaDeFiltroDePreinscripciones = esquemaDePaginacion.extend({ estado: estado.default('pendiente') });

const resumen = {
  id: z.string(),
  estado,
  recibidaEn: z.string(),
  alumno: z
    .object({ nombre: z.string(), apellido: z.string(), categoria: z.number().int().meta({ description: 'El año de nacimiento (RN-36).' }) })
    .nullable()
    .meta({ description: 'Nulo en una rechazada cuyos datos ya se borraron (RN-27).' }),
  alumnoId: z.string().nullable().meta({ description: 'El alumno que generó o reactivó, si está aprobada.' }),
  resuelta: z.object({ en: z.string(), por: z.string() }).nullable().meta({ description: 'Quién la aprobó o rechazó y cuándo. Nulo si está pendiente.' }),
};

/** Nunca lleva datos de salud (RNF-10). */
export const esquemaDeListadoDePreinscripciones = esquemaDePagina(z.object(resumen))
  .extend({ pendientes: z.number().int().meta({ description: 'Cuántas hay para revisar, sin importar el filtro.' }) })
  .meta({ id: 'ListadoDePreinscripciones' });

export const esquemaDePreinscripcion = z
  .object({
    ...resumen,
    datos: z
      .object({
        alumno: z.object({ dni: z.string(), nombre: z.string(), apellido: z.string(), fechaNacimiento: z.string(), domicilio: z.string(), escuelaAsiste: z.string().nullable() }),
        salud: z
          .object({ alergias: z.string().nullable(), condicionesMedicas: z.string().nullable() })
          .nullable()
          .meta({ description: 'Nulo en modo soporte: los datos de salud son solo de la escuela (RN-26).' }),
        tutores: z.array(
          z.object({
            dni: z.string(), nombre: z.string(), apellido: z.string(), parentesco: z.string(), telefono: z.string(),
            mail: z.string().nullable(), telefonoEmergencia: z.string().nullable(),
          }),
        ),
      })
      .nullable()
      .meta({ description: 'Nulo al aprobarla y a los 30 días de rechazarla (RN-27).' }),
  })
  .meta({ id: 'Preinscripcion' });

/** Qué personas de una preinscripción pendiente ya están cargadas (RN-29). */
export const esquemaDeDuplicados = z
  .object({
    alumno: z
      .object({ id: z.string(), nombre: z.string(), apellido: z.string(), estado: z.enum(['activo', 'baja']), deuda: z.string().meta({ description: 'Lo que debe por todo concepto (RN-34).' }) })
      .nullable()
      .meta({ description: 'Un alumno de la escuela con el mismo DNI.' }),
    tutores: z
      .array(z.object({ dni: z.string(), nombre: z.string(), apellido: z.string(), enLaEscuela: z.boolean() }))
      .meta({ description: 'Los que ya existen. Si son de otra escuela, no se da ningún otro dato.' }),
    pendientes: z
      .array(z.object({ id: z.string(), nombre: z.string(), apellido: z.string(), recibidaEn: z.string() }))
      .meta({ description: 'Otras preinscripciones pendientes del mismo alumno.' }),
  })
  .meta({ id: 'Duplicados' });

/** Aprobar lleva lo que se vio al revisar: si cambió, se rechaza en lugar de vincular a alguien sin confirmarlo (RN-29). */
export const esquemaDeAprobacion = z
  .strictObject({
    reactivar: identificador.nullable().meta({ description: 'El alumno dado de baja que vuelve. Nulo para crear uno nuevo.' }),
    tutoresExistentes: z.array(dni).max(6).meta({ description: 'Los DNI de los tutores que ya existen y se vinculan. Los demás se crean.' }),
  })
  .meta({ id: 'AprobacionDePreinscripcion' });

export const esquemaDePlanilla = z
  .object({
    enlace: z.string().nullable().meta({ description: 'La planilla con las respuestas del formulario. Nulo si la escuela todavía no la conectó.' }),
    cuenta: z.string().nullable().meta({ description: 'La dirección con la que hay que compartirla, solo para ver. Nulo si la plataforma no la tiene configurada.' }),
  })
  .meta({ id: 'PlanillaDePreinscripciones' });

export const esquemaDeCambioDePlanilla = z
  .strictObject({
    enlace: z
      .string()
      .trim()
      .max(500, 'El enlace es demasiado largo.')
      .regex(/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/[\w-]{20,100}(?:[/?#]|$)/, 'Pegá el enlace de la planilla de respuestas, que empieza con https://docs.google.com/spreadsheets/.'),
  })
  .meta({ id: 'CambioDePlanilla' });

export const esquemaDeImportacion = z
  .object({
    importadas: z.number().int(),
    conProblemas: z
      .array(
        z.object({
          fila: z.number().int().meta({ description: 'El número de fila en la planilla.' }),
          alumno: z.string().nullable().meta({ description: 'Nombre y apellido, si los completaron.' }),
          problemas: z.array(z.string()),
        }),
      )
      .meta({ description: 'Las respuestas que no entraron porque les falta un dato o no es válido. Se vuelven a intentar en la próxima importación.' }),
  })
  .meta({ id: 'ImportacionDePreinscripciones' });

export type DatosDePreinscripcion = z.infer<typeof esquemaDeDatosDePreinscripcion>;
export type FiltroDePreinscripciones = z.infer<typeof esquemaDeFiltroDePreinscripciones>;
export type ListadoDePreinscripciones = z.infer<typeof esquemaDeListadoDePreinscripciones>;
export type Preinscripcion = z.infer<typeof esquemaDePreinscripcion>;
export type Duplicados = z.infer<typeof esquemaDeDuplicados>;
export type Aprobacion = z.infer<typeof esquemaDeAprobacion>;
export type Planilla = z.infer<typeof esquemaDePlanilla>;
export type CambioDePlanilla = z.infer<typeof esquemaDeCambioDePlanilla>;
export type Importacion = z.infer<typeof esquemaDeImportacion>;
