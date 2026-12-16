// Configuración de Prisma (ADR-016). Prisma solo consulta y modifica datos: el esquema lo crean
// las migraciones SQL de db/migraciones, aplicadas con Flyway. Nunca se usa `prisma migrate`.
//
// `npm run prisma:leer-base` (prisma db pull) actualiza prisma/schema.prisma leyendo una base ya
// migrada. Se conecta con DATABASE_URL_DUENO (gestion_owner), que solo hace falta para eso.
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: process.env.DATABASE_URL_DUENO ?? '',
  },
});
