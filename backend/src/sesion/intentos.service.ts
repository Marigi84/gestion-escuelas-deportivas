import { Injectable } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos } from '../comun/base-de-datos.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';

/** RN-46: 5 intentos fallidos bloquean el ingreso por 15 minutos. */
const INTENTOS_MAXIMOS = 5;
const BLOQUEO = 15 * 60_000;

/** Los intentos fallidos de contraseña de cada usuario, al ingresar y al cambiarla (RN-46). */
@Injectable()
export class IntentosService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
  ) {}

  /** En una sola sentencia, para que dos intentos a la vez se cuenten los dos. Con el ingreso bloqueado no suma. */
  async anotarFallido(usuarioId: bigint): Promise<void> {
    const ahora = this.reloj.ahora();
    const hasta = new Date(ahora.getTime() + BLOQUEO);
    await this.baseDeDatos.$transaction(async (tx) => {
      // Un bloqueo que ya terminó deja `bloqueado_hasta` en el pasado: la cuenta empieza de nuevo.
      const [fila] = await tx.$queryRaw<{ bloqueado: boolean }[]>`
        update usuario u set intentos_fallidos = n.intentos,
          bloqueado_hasta = case when n.intentos >= ${INTENTOS_MAXIMOS} then ${hasta}::timestamptz end
        from (select id, case when bloqueado_hasta is null then intentos_fallidos + 1 else 1 end as intentos
              from usuario where id = ${usuarioId} and (bloqueado_hasta is null or bloqueado_hasta <= ${ahora}::timestamptz)
              for update) n
        where u.id = n.id
        returning u.bloqueado_hasta is not null as bloqueado`;
      if (fila?.bloqueado) {
        await this.auditoria.registrar(tx, { usuarioId, escuelaId: null }, { entidad: 'usuario', entidadId: usuarioId, accion: 'bloquear_ingreso' });
      }
    });
  }

  /** Con la contraseña correcta el contador vuelve a cero, salvo que el ingreso esté bloqueado: ahí no devuelve nada. */
  async ponerEnCero(
    usuarioId: bigint,
  ): Promise<{ estado: string; mail_verificado: boolean; es_superadmin: boolean } | undefined> {
    const [cuenta] = await this.baseDeDatos.$queryRaw<{ estado: string; mail_verificado: boolean; es_superadmin: boolean }[]>`
      update usuario set intentos_fallidos = 0, bloqueado_hasta = null
      where id = ${usuarioId} and (bloqueado_hasta is null or bloqueado_hasta <= ${this.reloj.ahora()}::timestamptz)
      returning estado, mail_verificado, es_superadmin`;
    return cuenta;
  }
}
