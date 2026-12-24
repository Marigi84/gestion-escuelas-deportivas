import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BaseDeDatos } from '../../src/comun/base-de-datos.js';
import { type BaseDePrueba, levantarBase } from './base-de-prueba.js';

// En los datos ficticios (V100) la escuela 1 tiene seis alumnos y el usuario 1 es su administrador.
const ESCUELA_DEMO = { escuelaId: 1n, usuarioId: 1n };

describe('Acceso a la base como gestion_app', () => {
  let base: BaseDePrueba;
  let baseDeDatos: BaseDeDatos;

  beforeAll(async () => {
    base = await levantarBase();
    baseDeDatos = new BaseDeDatos({ entorno: 'prueba', urlBaseDeDatos: base.urlApp, urlDeLaApp: 'https://app.ejemplo.test' });
  });

  afterAll(async () => {
    await baseDeDatos?.$disconnect();
    await base?.contenedor.stop();
  });

  it('dentro de su escuela ve sus alumnos', async () => {
    const alumnos = await baseDeDatos.enEscuela(ESCUELA_DEMO, (tx) => tx.alumno.count());
    expect(alumnos).toBe(6);
  });

  it('con otra escuela no ve ningún alumno de la demo', async () => {
    const alumnos = await baseDeDatos.enEscuela({ escuelaId: 999n, usuarioId: 1n }, (tx) => tx.alumno.count());
    expect(alumnos).toBe(0);
  });

  it('sin escuela fijada no ve ninguna fila', async () => {
    expect(await baseDeDatos.alumno.count()).toBe(0);
  });

  it('la escuela dura solo la transacción: la conexión vuelve limpia al grupo', async () => {
    await baseDeDatos.enEscuela(ESCUELA_DEMO, (tx) => tx.alumno.count());
    for (let i = 0; i < 10; i++) {
      const [fila] = await baseDeDatos.$queryRaw<{ escuela: string | null }[]>`
        select nullif(current_setting('app.escuela_id', true), '') as escuela`;
      expect(fila?.escuela).toBeNull();
    }
    expect(await baseDeDatos.alumno.count()).toBe(0);
  });

  it('si el trabajo falla, se deshace todo lo de la transacción', async () => {
    const antes = await baseDeDatos.enEscuela(ESCUELA_DEMO, (tx) => tx.alumno.count());
    await expect(
      baseDeDatos.enEscuela(ESCUELA_DEMO, async (tx) => {
        await tx.$executeRaw`update alumno set nombre = nombre || 'x' where escuela_id = 1`;
        throw new Error('falla a propósito');
      }),
    ).rejects.toThrow('falla a propósito');
    const cambiadas = await baseDeDatos.enEscuela(ESCUELA_DEMO, (tx) =>
      tx.alumno.count({ where: { nombre: { endsWith: 'x' } } }),
    );
    expect(cambiadas).toBe(0);
    expect(await baseDeDatos.enEscuela(ESCUELA_DEMO, (tx) => tx.alumno.count())).toBe(antes);
  });

  it('gestion_app no puede saltear la seguridad por filas ni crear tablas', async () => {
    const [rol] = await baseDeDatos.$queryRaw<{ rolbypassrls: boolean; rolsuper: boolean }[]>`
      select rolbypassrls, rolsuper from pg_roles where rolname = current_user`;
    expect(rol).toEqual({ rolbypassrls: false, rolsuper: false });
    await expect(baseDeDatos.$executeRaw`create table intento (id int)`).rejects.toThrow();
  });

  it('los textos con acentos y eñes van y vuelven sin cambios (RNF-24)', async () => {
    const [fila] = await baseDeDatos.$queryRaw<{ texto: string; codificacion: string }[]>`
      select ${'Ñandú, acción y pingüino'}::text as texto, current_setting('server_encoding') as codificacion`;
    expect(fila).toEqual({ texto: 'Ñandú, acción y pingüino', codificacion: 'UTF8' });
  });
});
