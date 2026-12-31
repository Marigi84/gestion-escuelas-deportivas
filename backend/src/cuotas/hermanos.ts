import { Prisma } from '../generado/prisma/client.js';

/** Los alumnos activos, y cuáles tienen al menos un hermano activo en la escuela (RN-06, RN-31). */
export const activos = (escuelaId: bigint): Prisma.Sql => Prisma.sql`activos as (
        select a.id, a.grupo_familiar_id is not null and count(*) over (partition by a.grupo_familiar_id) > 1 as con_hermanos
        from alumno a
        join permanencia p on p.escuela_id = a.escuela_id and p.alumno_id = a.id and p.fecha_baja is null
        where a.escuela_id = ${escuelaId}
      )`;
