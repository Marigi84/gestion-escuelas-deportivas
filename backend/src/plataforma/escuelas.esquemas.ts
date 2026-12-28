import { z } from 'zod';
import { esquemaDeAdministradorNuevo } from '../administradores/administradores.esquemas.js';
import { contacto, texto } from '../comun/campos.js';
import { esquemaDePagina, esquemaDePaginacion } from '../comun/paginacion.js';

const estado = z.enum(['activa', 'baja'], { error: 'El estado tiene que ser activa o baja.' });
const nombre = texto(120);

export const esquemaDeFiltroDeEscuelas = esquemaDePaginacion.extend({ estado: estado.optional() });

/** Crear una escuela con su primer administrador (`POST /plataforma/escuelas`, RN-41). */
export const esquemaDeEscuelaNueva = z
  .strictObject({
    nombre,
    codigo: z
      .string()
      .trim()
      .min(3, 'Tiene que tener entre 3 y 40 caracteres.')
      .max(40, 'Tiene que tener entre 3 y 40 caracteres.')
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Solo puede tener minúsculas, números y guiones, por ejemplo rojas-fc.')
      .meta({ description: 'Va en la dirección del portal y del sitio de la escuela. No se puede cambiar después.' }),
    administrador: esquemaDeAdministradorNuevo,
  })
  .meta({ id: 'EscuelaNueva' });

/** Modificar los datos de una escuela (`PUT /plataforma/escuelas/{id}`). */
export const esquemaDeCambiosDeEscuela = z.strictObject({ nombre, ...contacto }).meta({ id: 'CambiosDeEscuela' });

const fila = {
  id: z.string(),
  codigo: z.string(),
  nombre: z.string(),
  estado,
  fechaAlta: z.string().meta({ description: 'AAAA-MM-DD.' }),
  fechaBaja: z.string().nullable(),
  fechaLimite: z.string().nullable().meta({ description: 'Dada de baja, el día en que termina el plazo de 6 meses para reactivarla (RN-42).' }),
};

export const esquemaDeListadoDeEscuelas = esquemaDePagina(z.object(fila)).meta({ id: 'ListadoDeEscuelas' });

export const esquemaDeDetalleDeEscuela = z
  .object({
    ...fila,
    telefono: z.string().nullable(),
    mail: z.string().nullable(),
    direccion: z.string().nullable(),
    puedeReactivarse: z.boolean(),
    fechaAnonimizacion: z.string().nullable().meta({ description: 'El día en que se borraron sus datos personales (RN-42).' }),
  })
  .meta({ id: 'DetalleDeEscuela' });

export const esquemaDeEscuelaCreada = z
  .object({ escuela: esquemaDeDetalleDeEscuela, mailEnviado: z.boolean().meta({ description: 'Falso: la escuela se creó, pero no se pudo enviar el mail a su administrador.' }) })
  .meta({ id: 'EscuelaCreada' });

export type FiltroDeEscuelas = z.infer<typeof esquemaDeFiltroDeEscuelas>;
export type EscuelaNueva = z.infer<typeof esquemaDeEscuelaNueva>;
export type CambiosDeEscuela = z.infer<typeof esquemaDeCambiosDeEscuela>;
export type ListadoDeEscuelas = z.infer<typeof esquemaDeListadoDeEscuelas>;
export type DetalleDeEscuela = z.infer<typeof esquemaDeDetalleDeEscuela>;
export type EscuelaCreada = z.infer<typeof esquemaDeEscuelaCreada>;
