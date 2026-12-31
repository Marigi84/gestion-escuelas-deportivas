import { Inject, Injectable, type OnModuleDestroy, Optional } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generado/prisma/client.js';
import { CONFIGURACION, type Configuracion } from './configuracion.js';

/** Token opcional para fijar el tamaño del grupo de conexiones (por defecto, el de `pg`: 10). */
export const TAMANO_DEL_GRUPO = Symbol('TAMANO_DEL_GRUPO');

/** El cliente de Prisma dentro de una transacción. */
export type Transaccion = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

/** Quién hace el pedido y en qué escuela: sale de la sesión, validada en el servidor (ADR-011). */
export interface ContextoDeEscuela {
  escuelaId: bigint;
  usuarioId: bigint;
}

/** Fija la escuela para la seguridad por filas hasta el final de la transacción. Tiene que venir ya validada. */
export async function fijarEscuela(tx: Transaccion, escuelaId: bigint): Promise<void> {
  await tx.$queryRaw`select set_config('app.escuela_id', ${escuelaId.toString()}, true)`;
}

/**
 * Acceso a la base con Prisma, conectado como gestion_app.
 *
 * Las tablas con escuela solo se leen y se modifican con `enEscuela`, que abre una transacción y
 * fija la escuela y el usuario para la seguridad por filas (ADR-006). Sin eso, la base no devuelve
 * ninguna fila de esas tablas.
 */
@Injectable()
export class BaseDeDatos extends PrismaClient implements OnModuleDestroy {
  /**
   * @param tamanoDelGrupo cantidad máxima de conexiones abiertas a la vez. Si no se indica, usa el
   *   valor por defecto de `pg` (10). Sirve para probar un servidor con pocas conexiones.
   */
  constructor(
    @Inject(CONFIGURACION) configuracion: Configuracion,
    @Optional() @Inject(TAMANO_DEL_GRUPO) tamanoDelGrupo?: number,
  ) {
    super({
      adapter: new PrismaPg({
        connectionString: configuracion.urlBaseDeDatos,
        ...(tamanoDelGrupo === undefined ? {} : { max: tamanoDelGrupo }),
      }),
    });
  }

  /**
   * Corre `trabajo` en una transacción con la escuela y el usuario fijados. Se usa
   * `set_config(..., true)`, que equivale a `SET LOCAL`: el dato dura solo esta transacción, así
   * que la conexión vuelve limpia al grupo de conexiones compartido (pooler de Neon).
   *
   * @param limite cuántos milisegundos puede tardar. Los 5 segundos de Prisma alcanzan para todo lo que no recorre la
   *   escuela completa.
   */
  enEscuela<T>(contexto: ContextoDeEscuela, trabajo: (tx: Transaccion) => Promise<T>, limite = 5_000): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$queryRaw`select set_config('app.escuela_id', ${contexto.escuelaId.toString()}, true),
                                set_config('app.usuario_id', ${contexto.usuarioId.toString()}, true)`;
      return trabajo(tx);
    }, { timeout: limite });
  }

  /**
   * Como `enEscuela`, pero antes de tener una escuela activa: solo se ven los vínculos del propio usuario con sus
   * escuelas (al iniciar sesión, ADR-006). Las tablas de cada escuela no devuelven ninguna fila.
   */
  comoUsuario<T>(usuarioId: bigint, trabajo: (tx: Transaccion) => Promise<T>): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$queryRaw`select set_config('app.escuela_id', '', true), set_config('app.usuario_id', ${usuarioId.toString()}, true)`;
      return trabajo(tx);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
