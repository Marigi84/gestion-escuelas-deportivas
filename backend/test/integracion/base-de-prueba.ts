import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Client } from 'pg';

const DB = join(import.meta.dirname, '..', '..', 'db');
const CLAVE_DUENO = 'prueba-dueno';
const CLAVE_APP = 'prueba-app';

export interface BaseDePrueba {
  contenedor: StartedPostgreSqlContainer;
  /** Conexión como gestion_app, la misma que usa el backend. */
  urlApp: string;
  urlDueno: string;
}

/** Ordena V1, V2, ..., V10 por número de versión, como Flyway. */
const porVersion = (a: string, b: string): number =>
  Number(/^V(\d+)/.exec(a)?.[1]) - Number(/^V(\d+)/.exec(b)?.[1]);

/**
 * Levanta PostgreSQL 16 y crea la base como en producción: los usuarios con
 * scripts/crear-usuarios.sql, las migraciones de db/migraciones y los datos ficticios (V100 en adelante),
 * aplicados como gestion_owner. Las pruebas SQL de la base y Flyway se verifican aparte, en la
 * integración continua de la base.
 */
export async function levantarBase(): Promise<BaseDePrueba> {
  const contenedor = await new PostgreSqlContainer(process.env.IMAGEN_POSTGRES ?? 'postgres:16')
    .withDatabase('gestion')
    .withCopyFilesToContainer([
      { source: join(DB, '..', 'scripts', 'crear-usuarios.sql'), target: '/tmp/crear-usuarios.sql' },
    ])
    .start();

  const usuarios = await contenedor.exec([
    'psql', '-v', 'ON_ERROR_STOP=1', '-U', contenedor.getUsername(), '-d', 'gestion',
    '-v', 'base=gestion', '-v', `clave_owner=${CLAVE_DUENO}`, '-v', `clave_app=${CLAVE_APP}`,
    '-f', '/tmp/crear-usuarios.sql',
  ]);
  if (usuarios.exitCode !== 0) throw new Error(`No se pudieron crear los usuarios: ${usuarios.output}`);

  const url = (usuario: string, clave: string): string =>
    `postgresql://${usuario}:${clave}@${contenedor.getHost()}:${contenedor.getPort()}/gestion`;
  const urlDueno = url('gestion_owner', CLAVE_DUENO);

  const migraciones = readdirSync(join(DB, 'migraciones'));
  const archivos = [
    ...migraciones.filter((f) => f.startsWith('V')).sort(porVersion).map((f) => join(DB, 'migraciones', f)),
    ...readdirSync(join(DB, 'datos-prueba')).sort(porVersion).map((f) => join(DB, 'datos-prueba', f)),
    // Las repetibles van al final, como en Flyway.
    ...migraciones.filter((f) => f.startsWith('R')).sort().map((f) => join(DB, 'migraciones', f)),
  ];
  const dueno = new Client({ connectionString: urlDueno });
  await dueno.connect();
  try {
    for (const archivo of archivos) {
      await dueno.query('begin');
      await dueno.query(readFileSync(archivo, 'utf8'));
      await dueno.query('commit');
    }
  } finally {
    await dueno.end();
  }

  return { contenedor, urlApp: url('gestion_app', CLAVE_APP), urlDueno };
}
