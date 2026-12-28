import { z } from 'zod';
import { Prisma } from '../generado/prisma/client.js';

/** Lo que se escribe en el buscador de un listado. Vacío es no filtrar. */
export const textoDeBusqueda = z.string().trim().max(100, 'Tiene que tener 100 caracteres o menos.').optional();

/**
 * La condición para que `donde` tenga todas las palabras buscadas, en cualquier orden y sin distinguir mayúsculas ni
 * acentos (V13). Un DNI se puede buscar con puntos.
 */
export function contiene(donde: Prisma.Sql, buscado: string): Prisma.Sql {
  const palabras = buscado.split(/\s+/).filter(Boolean).map((palabra) => (/^[\d.]+$/.test(palabra) ? palabra.replaceAll('.', '') : palabra));
  return Prisma.join(palabras.map((palabra) => Prisma.sql`position(para_buscar(${palabra}) in para_buscar(${donde})) > 0`), ' and ');
}
