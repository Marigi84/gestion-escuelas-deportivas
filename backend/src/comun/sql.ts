import { Prisma } from '../generado/prisma/client.js';

/** El nombre de quien hizo algo o, si no lo cargó, su mail. */
export const nombreDe = (usuario: Prisma.Sql): Prisma.Sql =>
  Prisma.sql`(select coalesce(nullif(trim(concat_ws(' ', u.nombre, u.apellido)), ''), u.mail) from usuario u where u.id = ${usuario})`;
/** Un importe como texto con dos decimales (ADR-014). */
export const pesos = (importe: Prisma.Sql): Prisma.Sql => Prisma.sql`(${importe})::numeric(12,2)::text`;
/** Un momento en ISO 8601 y UTC, como los que arma JavaScript. */
export const momento = (columna: Prisma.Sql): Prisma.Sql => Prisma.sql`to_char(${columna} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
