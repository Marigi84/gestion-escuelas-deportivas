import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Transaccion } from '../comun/base-de-datos.js';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { ConflictoError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { ContrasenasService } from '../contrasena/contrasenas.service.js';
import { CorreoService } from '../correo/correo.service.js';

export interface AdministradorNuevo {
  nombre: string;
  apellido: string;
  mail: string;
}

/** El mail que hay que enviar cuando se confirme el alta: la invitación, o un aviso si la persona ya tenía cuenta. */
export interface MailDeAlta {
  para: string;
  invitacion: string | null;
}

/** No es un hash de BCrypt: con esto no se puede ingresar hasta elegir la contraseña con el enlace. */
const SIN_CONTRASENA = 'sin-contrasena';

/** Alta de administradores de una escuela (RN-38). */
@Injectable()
export class AdministradoresService {
  private readonly registro = new Logger(AdministradoresService.name);

  constructor(
    private readonly contrasenas: ContrasenasService,
    private readonly correo: CorreoService,
    private readonly reloj: RelojDeNegocio,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
  ) {}

  /**
   * Da permisos en la escuela a la persona de ese mail y le crea la cuenta si no tiene (RN-40: una misma persona
   * puede administrar varias). La transacción ya tiene que tener fijada la escuela.
   */
  async alta(tx: Transaccion, escuelaId: bigint, { nombre, apellido, mail }: AdministradorNuevo): Promise<MailDeAlta> {
    const [existente] = await tx.$queryRaw<{ id: bigint; mail: string; estado: string; es_superadmin: boolean; sin_contrasena: boolean }[]>`
      select id, mail, estado, es_superadmin, contrasena_hash = ${SIN_CONTRASENA} as sin_contrasena
      from usuario where lower(mail) = lower(${mail}) for update`;
    if (existente?.es_superadmin) throw new ConflictoError('Ese mail es de un superadministrador de la plataforma. Usá otro.');
    if (existente && existente.estado !== 'activo') throw new ConflictoError('Ese mail es de una cuenta dada de baja. Usá otro.');

    const id =
      existente?.id ??
      (
        await tx.usuario.create({
          data: {
            nombre,
            apellido,
            mail,
            mail_verificado: false,
            estado: 'activo',
            es_superadmin: false,
            contrasena_hash: SIN_CONTRASENA,
            intentos_fallidos: 0,
            debe_cambiar_contrasena: false,
          },
          select: { id: true },
        })
      ).id;
    await tx.usuario_escuela.create({ data: { usuario_id: id, escuela_id: escuelaId, estado: 'activo', fecha_alta: new Date(this.reloj.hoy()) } });
    const necesitaInvitacion = !existente || existente.sin_contrasena;
    return { para: existente?.mail ?? mail, invitacion: necesitaInvitacion ? await this.contrasenas.crearInvitacion(tx, id) : null };
  }

  /** Después de confirmar la transacción. Dice si salió: el alta vale igual, pero hay que avisarle a quien la hizo. */
  async avisar({ para, invitacion }: MailDeAlta, escuela: string): Promise<boolean> {
    try {
      if (invitacion !== null) await this.contrasenas.enviarInvitacion(para, invitacion);
      else {
        await this.correo.enviar({
          para,
          asunto: 'Administrás una escuela nueva en SportGestor',
          parrafos: [`Desde ahora también administrás ${escuela} en SportGestor.`, 'Ingresá con tu mail y tu contraseña de siempre, y elegí la escuela.'],
          boton: { texto: 'Ingresar', direccion: new URL('/ingreso', this.configuracion.urlDeLaApp).href },
        });
      }
      return true;
    } catch (error) {
      this.registro.error(`No se pudo avisar el alta: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }
}
