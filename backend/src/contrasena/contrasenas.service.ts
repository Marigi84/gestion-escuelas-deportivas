import { Inject, Injectable, Logger } from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type Transaccion } from '../comun/base-de-datos.js';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { crearToken, hashDeToken } from '../comun/cookies.js';
import { NoEncontradoError, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { CorreoService, type Mensaje } from '../correo/correo.service.js';
import { esMuyConocida } from './contrasenas-conocidas.js';
import { IntentosService } from '../sesion/intentos.service.js';
import { type Sesion, SesionesService } from '../sesion/sesiones.service.js';

const HORA = 60 * 60_000;
/** RN-47: el enlace para restablecer vence en 1 hora. RN-38: la invitación, en 48. */
const DURACION = { restablecimiento: HORA, invitacion: 48 * HORA } as const;
type TipoDeEnlace = keyof typeof DURACION;

/** Para que nadie llene de mensajes una casilla ajena ni gaste el límite diario del servicio de correo. */
const ENLACES_POR_HORA = 3;
/** El pedido tarda siempre esto como mínimo: si el mail no existe, no se nota por la demora. */
export const DEMORA_MINIMA = Symbol('DEMORA_MINIMA');
export const COSTO_BCRYPT = 10;

/** Con el mismo enlace, el mail cambia según por qué le llega. */
export type MotivoDeInvitacion = 'invitacion' | 'registro';
type MotivoDeRestablecimiento = 'restablecimiento' | 'cuenta_existente';

const MENSAJES: Record<MotivoDeInvitacion | MotivoDeRestablecimiento, (direccion: string) => Omit<Mensaje, 'para'>> = {
  restablecimiento: (direccion) => ({
    asunto: 'Restablecer tu contraseña de SportGestor',
    parrafos: [
      'Recibimos un pedido para restablecer tu contraseña de SportGestor.',
      'El enlace vence en 1 hora y sirve una sola vez.',
      'Si no lo pediste, no hace falta que hagas nada: tu contraseña sigue siendo la misma.',
    ],
    boton: { texto: 'Elegir una contraseña nueva', direccion },
  }),
  invitacion: (direccion) => ({
    asunto: 'Te invitaron a SportGestor',
    parrafos: [
      'Tenés una cuenta nueva de administración en SportGestor. Para empezar, elegí tu contraseña.',
      'El enlace vence en 48 horas y sirve una sola vez. Si vence, pedí que te envíen otro.',
    ],
    boton: { texto: 'Elegir mi contraseña', direccion },
  }),
  registro: (direccion) => ({
    asunto: 'Confirmá tu mail para empezar con SportGestor',
    parrafos: [
      'Registraste tu escuela en SportGestor. Para confirmar que este mail es tuyo y empezar a usarla, elegí tu contraseña.',
      'El enlace vence en 48 horas y sirve una sola vez.',
      'Si no la registraste, no hace falta que hagas nada.',
    ],
    boton: { texto: 'Confirmar y elegir mi contraseña', direccion },
  }),
  cuenta_existente: (direccion) => ({
    asunto: 'Ya tenés una cuenta en SportGestor',
    parrafos: [
      'Recibimos un pedido para registrar una escuela con este mail, que ya tiene una cuenta. No creamos otra escuela.',
      'Podés ingresar con tu contraseña de siempre. Si no la recordás, elegí una nueva: el enlace vence en 1 hora y sirve una sola vez.',
      'Si querés sumar otra escuela, escribinos a hola@sportgestor.com.ar. Si no hiciste el pedido, no hace falta que hagas nada.',
    ],
    boton: { texto: 'Elegir una contraseña nueva', direccion },
  }),
};

function rechazarSiEsMuyConocida(contrasena: string): void {
  if (esMuyConocida(contrasena)) {
    throw new ReglaDeNegocioError('RN-47', 'Esa contraseña es muy conocida y se adivina fácil. Elegí otra, por ejemplo tres palabras que no tengan relación.');
  }
}

/** Contraseña olvidada, invitación y cambio de contraseña de administradores y superadministradores (RN-38, RN-47). */
@Injectable()
export class ContrasenasService {
  private readonly registro = new Logger(ContrasenasService.name);

  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly sesiones: SesionesService,
    private readonly intentos: IntentosService,
    private readonly auditoria: AuditoriaService,
    private readonly correo: CorreoService,
    private readonly reloj: RelojDeNegocio,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
    @Inject(DEMORA_MINIMA) private readonly demoraMinima: number,
  ) {}

  /**
   * Envía el enlace si el mail es de una cuenta activa y no pidió demasiados. Termina igual en todos los casos,
   * también si el correo falla: así no se puede averiguar qué mails tienen cuenta.
   */
  async pedirEnlace(mail: string): Promise<void> {
    await this.conDemoraMinima(() => this.intentarRestablecimiento(mail, 'restablecimiento'));
  }

  /** Quisieron registrar una escuela con un mail que ya tiene cuenta: se le avisa a su casilla, no en la pantalla (RN-41). */
  avisarCuentaExistente(mail: string): Promise<void> {
    return this.intentarRestablecimiento(mail, 'cuenta_existente');
  }

  /** Hace que la acción tarde siempre un mínimo, para que la demora no revele si el mail tiene cuenta. */
  async conDemoraMinima(accion: () => Promise<void>): Promise<void> {
    const demora = new Promise((listo) => setTimeout(listo, this.demoraMinima));
    await accion();
    await demora;
  }

  private async intentarRestablecimiento(mail: string, motivo: MotivoDeRestablecimiento): Promise<void> {
    try {
      await this.enviarRestablecimiento(mail, motivo);
    } catch (error) {
      this.registro.error(`No se pudo enviar el enlace: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** Fija la contraseña con el enlace, cierra todas las sesiones y quita el bloqueo por intentos. */
  async usarEnlace(token: string, contrasena: string): Promise<void> {
    rechazarSiEsMuyConocida(contrasena);
    const contrasenaHash = await hash(contrasena, COSTO_BCRYPT);
    await this.baseDeDatos.$transaction(async (tx) => {
      const ahora = this.reloj.ahora();
      const tokenHash = hashDeToken(token);
      // En una sola sentencia: si el enlace se usa dos veces a la vez, solo una lo encuentra sin usar.
      const [enlace] = await tx.$queryRaw<{ usuario_id: bigint }[]>`
        update restablecimiento_contrasena r set usado_en = ${ahora}::timestamptz
        from usuario u
        where r.token_hash = ${tokenHash} and r.usado_en is null and r.vence_en > ${ahora}::timestamptz
          and u.id = r.usuario_id and u.estado = 'activo'
        returning r.usuario_id`;
      if (!enlace) throw new NoEncontradoError('El enlace venció o ya se usó. Pedí uno nuevo.');
      await tx.usuario.update({
        where: { id: enlace.usuario_id },
        data: {
          contrasena_hash: contrasenaHash,
          debe_cambiar_contrasena: false,
          intentos_fallidos: 0,
          bloqueado_hasta: null,
          // El enlace llegó a su casilla: el mail es suyo.
          mail_verificado: true,
        },
      });
      await this.anularEnlaces(tx, enlace.usuario_id, ahora);
      await this.sesiones.cerrarTodas(tx, enlace.usuario_id);
      await this.registrar(tx, enlace.usuario_id, 'fijar_contrasena_con_enlace');
    });
  }

  /** Cambia la contraseña propia. La sesión actual sigue abierta y las demás se cierran. */
  async cambiar(sesion: Sesion, actual: string, nueva: string): Promise<void> {
    const { contrasena_hash: guardada } = await this.baseDeDatos.usuario.findUniqueOrThrow({
      where: { id: sesion.usuarioId },
      select: { contrasena_hash: true },
    });
    // Los intentos se cuentan con los del ingreso: una sesión abierta no sirve para adivinar la contraseña.
    const coincide = await compare(actual, guardada);
    if (!coincide) await this.intentos.anotarFallido(sesion.usuarioId);
    if (!coincide || !(await this.intentos.ponerEnCero(sesion.usuarioId))) {
      throw new ReglaDeNegocioError('RN-46', 'La contraseña actual no es correcta. Después de 5 intentos fallidos, se bloquea por 15 minutos.');
    }
    if (nueva === actual) throw new ReglaDeNegocioError('RN-47', 'La contraseña nueva tiene que ser distinta de la actual.');
    rechazarSiEsMuyConocida(nueva);

    const contrasenaHash = await hash(nueva, COSTO_BCRYPT);
    await this.baseDeDatos.$transaction(async (tx) => {
      await tx.usuario.update({ where: { id: sesion.usuarioId }, data: { contrasena_hash: contrasenaHash, debe_cambiar_contrasena: false } });
      await this.anularEnlaces(tx, sesion.usuarioId, this.reloj.ahora());
      await this.sesiones.cerrarTodas(tx, sesion.usuarioId, sesion.tokenHash);
      await this.registrar(tx, sesion.usuarioId, 'cambiar_contrasena');
    });
  }

  /** Crea el enlace de la invitación (RN-38) en la transacción que da de alta la cuenta. Se envía después de confirmarla. */
  async crearInvitacion(tx: Transaccion, usuarioId: bigint): Promise<string> {
    return (await this.crearEnlace(tx, usuarioId, 'invitacion', this.reloj.ahora())).direccion;
  }

  /** Otra invitación, para quien no llegó a usar la anterior, que deja de servir. */
  async renovarInvitacion(tx: Transaccion, usuarioId: bigint): Promise<string> {
    const ahora = this.reloj.ahora();
    const enviadas = await tx.restablecimiento_contrasena.count({
      where: { usuario_id: usuarioId, tipo: 'invitacion', creado_en: { gt: new Date(ahora.getTime() - HORA) } },
    });
    if (enviadas >= ENLACES_POR_HORA) {
      throw new ReglaDeNegocioError('RN-38', `Ya se le enviaron ${ENLACES_POR_HORA} invitaciones en la última hora. Pedile que revise el correo no deseado.`);
    }
    await this.anularEnlaces(tx, usuarioId, ahora);
    return this.crearInvitacion(tx, usuarioId);
  }

  enviarInvitacion(para: string, direccion: string, motivo: MotivoDeInvitacion): Promise<void> {
    return this.correo.enviar({ para, ...MENSAJES[motivo](direccion) });
  }

  private async enviarRestablecimiento(mail: string, motivo: MotivoDeRestablecimiento): Promise<void> {
    const enlace = await this.baseDeDatos.$transaction(async (tx) => {
      // La fila queda tomada hasta el final: dos pedidos a la vez no pasan juntos el límite.
      const [usuario] = await tx.$queryRaw<{ id: bigint; mail: string }[]>`
        select id, mail from usuario where lower(mail) = lower(${mail}) and estado = 'activo' for update`;
      if (!usuario) return null;
      const ahora = this.reloj.ahora();
      const pedidos = await tx.restablecimiento_contrasena.count({
        where: { usuario_id: usuario.id, tipo: 'restablecimiento', usado_en: null, creado_en: { gt: new Date(ahora.getTime() - HORA) } },
      });
      if (pedidos >= ENLACES_POR_HORA) return null;
      const creado = await this.crearEnlace(tx, usuario.id, 'restablecimiento', ahora);
      await this.registrar(tx, usuario.id, 'pedir_enlace_de_contrasena');
      return { ...creado, para: usuario.mail };
    });
    if (!enlace) return;
    try {
      await this.correo.enviar({ para: enlace.para, ...MENSAJES[motivo](enlace.direccion) });
    } catch (error) {
      // No llegó: se anula para que no cuente en el límite.
      await this.baseDeDatos.restablecimiento_contrasena.update({ where: { id: enlace.id }, data: { usado_en: this.reloj.ahora() } });
      throw error;
    }
  }

  /** En la base queda solo el hash: el enlace completo está únicamente en el mail. */
  private async crearEnlace(tx: Transaccion, usuarioId: bigint, tipo: TipoDeEnlace, ahora: Date): Promise<{ id: bigint; direccion: string }> {
    const token = crearToken();
    const { id } = await tx.restablecimiento_contrasena.create({
      data: { usuario_id: usuarioId, tipo, token_hash: hashDeToken(token), creado_en: ahora, vence_en: new Date(ahora.getTime() + DURACION[tipo]) },
      select: { id: true },
    });
    return { id, direccion: new URL(`/nueva-contrasena/${token}`, this.configuracion.urlDeLaApp).href };
  }

  /** Al cambiar la contraseña, los enlaces que quedaban dejan de servir. */
  private async anularEnlaces(tx: Transaccion, usuarioId: bigint, ahora: Date): Promise<void> {
    await tx.restablecimiento_contrasena.updateMany({ where: { usuario_id: usuarioId, usado_en: null }, data: { usado_en: ahora } });
  }

  private registrar(tx: Transaccion, usuarioId: bigint, accion: string): Promise<void> {
    return this.auditoria.registrar(tx, { usuarioId, escuelaId: null }, { entidad: 'usuario', entidadId: usuarioId, accion });
  }
}
