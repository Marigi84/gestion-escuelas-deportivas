import { Inject, Injectable, Logger } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { ConflictoError, NoEncontradoError, ReglaDeNegocioError, ServicioNoDisponibleError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { ContrasenasService, type MotivoDeInvitacion } from '../contrasena/contrasenas.service.js';
import { CorreoService } from '../correo/correo.service.js';
import { Prisma } from '../generado/prisma/client.js';
import { SesionesService } from '../sesion/sesiones.service.js';
import type { AdministradorNuevo, Administradores, AltaDeAdministrador } from './administradores.esquemas.js';

/** El mail que hay que enviar cuando se confirme el alta: la invitación, o un aviso si la persona ya tenía cuenta. */
export interface MailDeAlta {
  usuarioId: bigint;
  para: string;
  invitacion: string | null;
}

/** No es un hash de BCrypt: con esto no se puede ingresar hasta elegir la contraseña con el enlace. */
const SIN_CONTRASENA = 'sin-contrasena';

/** Una persona con permisos en la escuela, haya elegido o no su contraseña. */
interface Vinculo {
  estado: 'activo' | 'baja';
  mail: string;
  sinContrasena: boolean;
}

/** Los administradores de cada escuela: listado, alta con invitación, reenvío y baja (CU-21, RN-38). */
@Injectable()
export class AdministradoresService {
  private readonly registro = new Logger(AdministradoresService.name);

  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly sesiones: SesionesService,
    private readonly contrasenas: ContrasenasService,
    private readonly correo: CorreoService,
    private readonly reloj: RelojDeNegocio,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
  ) {}

  listar(contexto: ContextoDeEscuela): Promise<Administradores> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      await this.exigirEscuela(tx, contexto.escuelaId);
      return this.leer(tx, contexto.escuelaId);
    });
  }

  async agregar(contexto: ContextoDeEscuela, datos: AdministradorNuevo): Promise<AltaDeAdministrador> {
    const { administradores, mail, escuela } = await this.baseDeDatos
      .enEscuela(contexto, async (tx) => {
        const { nombre, estado } = await this.exigirEscuela(tx, contexto.escuelaId);
        if (estado !== 'activa') throw new ConflictoError('La escuela está dada de baja. Reactivala antes de sumar administradores.');
        const mailDeAlta = await this.alta(tx, contexto.escuelaId, datos);
        await this.registrar(tx, contexto, mailDeAlta.usuarioId, 'dar_de_alta_administrador');
        return { administradores: (await this.leer(tx, contexto.escuelaId)).administradores, mail: mailDeAlta, escuela: nombre };
      })
      .catch((error: unknown) => {
        // Otra alta del mismo mail entró entre el control y el guardado.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictoError('Ese mail se acaba de usar en otra alta. Actualizá la página y revisá el listado.');
        }
        throw error;
      });
    return { administradores, yaTeniaCuenta: mail.invitacion === null, mailEnviado: await this.avisar(mail, escuela) };
  }

  async reenviarInvitacion(contexto: ContextoDeEscuela, id: bigint): Promise<Administradores> {
    const { administradores, mail } = await this.baseDeDatos.enEscuela(contexto, async (tx) => {
      // La persona queda tomada hasta el final: dos reenvíos a la vez no pasan juntos el límite.
      await tx.$queryRaw`select 1 as ok from usuario where id = ${id} for update`;
      const vinculo = await this.vinculo(tx, contexto.escuelaId, id);
      if (vinculo.estado === 'baja') throw new ConflictoError('Esa persona está dada de baja en la escuela.');
      if (!vinculo.sinContrasena) throw new ConflictoError('Esa persona ya eligió su contraseña. Si la olvidó, puede usar “Olvidé mi contraseña”.');
      const invitacion = await this.contrasenas.renovarInvitacion(tx, id);
      await this.registrar(tx, contexto, id, 'reenviar_invitacion');
      return { administradores: await this.leer(tx, contexto.escuelaId), mail: { usuarioId: id, para: vinculo.mail, invitacion } };
    });
    if (!(await this.avisar(mail, ''))) throw new ServicioNoDisponibleError('No se pudo enviar el mail. Probá de nuevo en unos minutos.');
    return administradores;
  }

  darDeBaja(contexto: ContextoDeEscuela, id: bigint): Promise<Administradores> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      // De a una baja por escuela: si dos administradores se dan de baja a la vez, la segunda ya ve la primera.
      await tx.$queryRaw`select 1 as ok from escuela where id = ${contexto.escuelaId} for update`;
      const vinculo = await this.vinculo(tx, contexto.escuelaId, id);
      if (vinculo.estado === 'baja') throw new ConflictoError('Esa persona ya está dada de baja en la escuela.');
      // Quien todavía no eligió su contraseña no puede entrar: no alcanza para dejarle la escuela.
      const [quedan] = await tx.$queryRaw<{ alguien: boolean }[]>`
        select exists (
          select 1 from usuario_escuela ue join usuario u on u.id = ue.usuario_id
          where ue.escuela_id = ${contexto.escuelaId} and ue.estado = 'activo' and ue.usuario_id <> ${id} and u.estado = 'activo'
            and (${vinculo.sinContrasena} or u.contrasena_hash <> ${SIN_CONTRASENA})) as alguien`;
      if (!quedan?.alguien) {
        throw new ReglaDeNegocioError('RN-38', 'La escuela tiene que quedar con al menos un administrador que ya haya ingresado. Primero sumá a otra persona.');
      }
      await tx.usuario_escuela.update({ where: { usuario_id_escuela_id: { usuario_id: id, escuela_id: contexto.escuelaId } }, data: { estado: 'baja' } });
      await this.sesiones.cerrarLasDeEscuela(tx, contexto.escuelaId, id);
      await this.registrar(tx, contexto, id, 'dar_de_baja_administrador');
      return this.leer(tx, contexto.escuelaId);
    });
  }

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
    const vinculo = { usuario_id: id, escuela_id: escuelaId };
    const anterior = existente && (await tx.usuario_escuela.findUnique({ where: { usuario_id_escuela_id: vinculo }, select: { estado: true } }));
    if (anterior?.estado === 'activo') throw new ConflictoError('Esa persona ya administra la escuela.');
    const vigencia = { estado: 'activo', fecha_alta: new Date(this.reloj.hoy()) };
    if (anterior) await tx.usuario_escuela.update({ where: { usuario_id_escuela_id: vinculo }, data: vigencia });
    else await tx.usuario_escuela.create({ data: { ...vinculo, ...vigencia } });
    const necesitaInvitacion = !existente || existente.sin_contrasena;
    return { usuarioId: id, para: existente?.mail ?? mail, invitacion: necesitaInvitacion ? await this.contrasenas.crearInvitacion(tx, id) : null };
  }

  /** Después de confirmar la transacción. Dice si salió: el alta vale igual, pero hay que avisarle a quien la hizo. */
  async avisar({ para, invitacion }: MailDeAlta, escuela: string, motivo: MotivoDeInvitacion = 'invitacion'): Promise<boolean> {
    try {
      if (invitacion !== null) await this.contrasenas.enviarInvitacion(para, invitacion, motivo);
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

  private async exigirEscuela(tx: Transaccion, id: bigint): Promise<{ nombre: string; estado: string }> {
    const escuela = await tx.escuela.findUnique({ where: { id }, select: { nombre: true, estado: true } });
    if (!escuela) throw new NoEncontradoError('No existe esa escuela.');
    return escuela;
  }

  private async vinculo(tx: Transaccion, escuelaId: bigint, usuarioId: bigint): Promise<Vinculo> {
    const [vinculo] = await tx.$queryRaw<Vinculo[]>`
      select ue.estado, u.mail, u.contrasena_hash = ${SIN_CONTRASENA} as "sinContrasena"
      from usuario_escuela ue join usuario u on u.id = ue.usuario_id
      where ue.escuela_id = ${escuelaId} and ue.usuario_id = ${usuarioId}`;
    // ADR-014: no se revela si es de otra escuela.
    if (!vinculo) throw new NoEncontradoError('No existe ese administrador.');
    return vinculo;
  }

  private async leer(tx: Transaccion, escuelaId: bigint): Promise<Administradores> {
    const administradores = await tx.$queryRaw<Administradores['administradores']>`
      select a.id, a.nombre, a.apellido, a.mail, a.estado, a."fechaAlta",
        a.estado = 'invitado' and not exists (
          select 1 from restablecimiento_contrasena r
          where r.usuario_id = a.id::bigint and r.usado_en is null and r.vence_en > ${this.reloj.ahora()}::timestamptz) as "invitacionVencida"
      from (
        select u.id::text as id, u.nombre, u.apellido, coalesce(u.mail, '') as mail, ue.fecha_alta::text as "fechaAlta",
          case when ue.estado = 'baja' then 'baja' when u.contrasena_hash = ${SIN_CONTRASENA} then 'invitado' else 'activo' end as estado
        from usuario_escuela ue join usuario u on u.id = ue.usuario_id
        where ue.escuela_id = ${escuelaId}) a
      order by a.estado = 'baja', lower(coalesce(a.apellido, a.mail)), lower(a.nombre), a.mail`;
    return { administradores };
  }

  private registrar(tx: Transaccion, contexto: ContextoDeEscuela, usuarioId: bigint, accion: string): Promise<void> {
    return this.auditoria.registrar(tx, contexto, { entidad: 'usuario', entidadId: usuarioId, accion });
  }
}
