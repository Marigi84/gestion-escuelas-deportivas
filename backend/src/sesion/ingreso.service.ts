import { Injectable } from '@nestjs/common';
import { compare } from 'bcryptjs';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type Transaccion } from '../comun/base-de-datos.js';
import { AccesoDenegadoError, NoAutenticadoError, NoEncontradoError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import type { SesionActual } from './sesion.esquemas.js';
import { type Rol, type Sesion, SesionesService } from './sesiones.service.js';

/** RN-46: 5 intentos fallidos bloquean el ingreso por 15 minutos. */
const INTENTOS_MAXIMOS = 5;
const BLOQUEO = 15 * 60_000;

/**
 * El mismo mensaje si el mail no existe, si la contraseña está mal o si el ingreso está bloqueado: así no se puede
 * averiguar qué mails tienen cuenta. Avisa del bloqueo sin decir si ya ocurrió.
 */
const INGRESO_RECHAZADO = 'El mail o la contraseña no son correctos. Después de 5 intentos fallidos, el ingreso se bloquea por 15 minutos.';

/** Un hash de una contraseña que nadie tiene: con un mail que no existe se tarda lo mismo en responder. */
const HASH_SIN_USUARIO = '$2b$10$yRmOZvZ9j14KsH/yXzBWOeR2Z9NBHHZ2xsFoleq5lYSylB5oIPEEm';

interface EscuelaDelAdministrador {
  id: bigint;
  codigo: string;
  nombre: string;
}

export interface SesionCreada {
  token: string;
  venceEn: Date;
}

/** Iniciar sesión, elegir la escuela y cerrar sesión de administradores y superadministradores (CU-29, ADR-011). */
@Injectable()
export class IngresoService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly sesiones: SesionesService,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
  ) {}

  /**
   * Verifica la contraseña y crea la sesión. Con una sola escuela queda activa; con varias, falta elegirla.
   * @param tokenAnterior la sesión que ya tenía el navegador: se cierra.
   */
  async ingresar(mail: string, contrasena: string, tokenAnterior: string | null): Promise<SesionCreada> {
    // `lower` como el índice único de la tabla: el mail no distingue mayúsculas.
    const [usuario] = await this.baseDeDatos.$queryRaw<{ id: bigint; contrasena_hash: string }[]>`
      select id, contrasena_hash from usuario where lower(mail) = lower(${mail})`;
    const coincide = await compare(contrasena, usuario?.contrasena_hash ?? HASH_SIN_USUARIO);
    if (!usuario) throw new NoAutenticadoError(INGRESO_RECHAZADO);
    if (!coincide) {
      await this.anotarIntentoFallido(usuario.id);
      throw new NoAutenticadoError(INGRESO_RECHAZADO);
    }
    const cuenta = await this.ponerEnCeroLosIntentos(usuario.id);
    if (!cuenta) throw new NoAutenticadoError(INGRESO_RECHAZADO);

    // Desde acá ya demostró que la cuenta es suya, así que se le puede decir qué pasa.
    if (cuenta.estado !== 'activo') throw new AccesoDenegadoError('Tu cuenta está dada de baja. Comunicate con la escuela o con soporte.');
    if (!cuenta.mail_verificado) throw new AccesoDenegadoError('Todavía no verificaste tu mail. Buscá el mensaje que te enviamos.', 'RN-41');

    return this.baseDeDatos.comoUsuario(usuario.id, async (tx) => {
      if (tokenAnterior !== null) await this.sesiones.cerrar(tx, tokenAnterior);
      const escuelas = cuenta.es_superadmin ? [] : await this.escuelasDe(tx, usuario.id);
      const [unica, ...otras] = escuelas;
      if (!cuenta.es_superadmin && !unica) {
        throw new AccesoDenegadoError('Tu cuenta no administra ninguna escuela activa. Comunicate con la escuela o con soporte.');
      }
      const rol: Rol = cuenta.es_superadmin ? 'superadmin' : 'admin';
      const escuelaId = otras.length === 0 ? (unica?.id ?? null) : null;
      return this.abrir(tx, { usuarioId: usuario.id, rol, escuelaId }, 'ingresar');
    });
  }

  /** Elegir la escuela, o cambiarla: se crea una sesión nueva y se cierra la actual, sin alargar las 8 horas. */
  async elegirEscuela(sesion: Sesion, tokenActual: string, codigo: string): Promise<SesionCreada> {
    if (sesion.rol !== 'admin') throw new AccesoDenegadoError();
    return this.baseDeDatos.comoUsuario(sesion.usuarioId, async (tx) => {
      const elegida = (await this.escuelasDe(tx, sesion.usuarioId)).find((escuela) => escuela.codigo === codigo);
      // ADR-014: no se revela si la escuela existe.
      if (!elegida) throw new NoEncontradoError('La escuela no está entre las que administrás.');
      await this.sesiones.cerrar(tx, tokenActual);
      return this.abrir(tx, { usuarioId: sesion.usuarioId, rol: 'admin', escuelaId: elegida.id, venceEn: sesion.venceEn }, 'elegir_escuela');
    });
  }

  escuelas(usuarioId: bigint): Promise<EscuelaDelAdministrador[]> {
    return this.baseDeDatos.comoUsuario(usuarioId, (tx) => this.escuelasDe(tx, usuarioId));
  }

  async cerrar(sesion: Sesion, token: string): Promise<void> {
    await this.baseDeDatos.comoUsuario(sesion.usuarioId, async (tx) => {
      await this.sesiones.cerrar(tx, token);
      await this.registrar(tx, sesion, 'cerrar_sesion');
    });
  }

  /** Los datos de la sesión para la aplicación. */
  async consultar({ usuarioId, rol, escuelaId }: Sesion): Promise<SesionActual> {
    return this.baseDeDatos.comoUsuario(usuarioId, async (tx) => {
      const usuario = await tx.usuario.findUniqueOrThrow({
        where: { id: usuarioId },
        select: { nombre: true, apellido: true, mail: true, debe_cambiar_contrasena: true },
      });
      const administradas = rol === 'admin' ? await this.escuelasDe(tx, usuarioId) : [];
      return {
        usuarioId: usuarioId.toString(),
        usuario: [usuario.nombre, usuario.apellido].filter(Boolean).join(' ') || (usuario.mail ?? ''),
        rol,
        escuela: escuelaId === null ? null : await this.escuelaActiva(tx, escuelaId),
        puedeCambiarDeEscuela: administradas.length > 1,
        debeCambiarContrasena: usuario.debe_cambiar_contrasena,
      };
    });
  }

  private async escuelaActiva(tx: Transaccion, escuelaId: bigint): Promise<NonNullable<SesionActual['escuela']>> {
    await this.fijarEscuela(tx, escuelaId);
    const escuela = await tx.escuela.findUniqueOrThrow({
      where: { id: escuelaId },
      select: { codigo: true, nombre: true, configuracion: { select: { color_primario: true } } },
    });
    // La dirección del escudo llega con la carga del archivo (#53).
    return { codigo: escuela.codigo, nombre: escuela.nombre, color: escuela.configuracion?.color_primario ?? null, escudo: null };
  }

  private async abrir(
    tx: Transaccion,
    datos: { usuarioId: bigint; rol: Rol; escuelaId: bigint | null; venceEn?: Date },
    accion: string,
  ): Promise<SesionCreada> {
    const creada = await this.sesiones.crear(tx, datos);
    await this.registrar(tx, datos, accion);
    return creada;
  }

  private async registrar(tx: Transaccion, autor: { usuarioId: bigint; escuelaId: bigint | null }, accion: string): Promise<void> {
    if (autor.escuelaId !== null) await this.fijarEscuela(tx, autor.escuelaId);
    await this.auditoria.registrar(tx, autor, { entidad: 'usuario', entidadId: autor.usuarioId, accion });
  }

  /** La escuela ya está validada contra `usuario_escuela`: se fija para la seguridad por filas de esta transacción. */
  private async fijarEscuela(tx: Transaccion, escuelaId: bigint): Promise<void> {
    await tx.$queryRaw`select set_config('app.escuela_id', ${escuelaId.toString()}, true)`;
  }

  /** Las escuelas activas donde el usuario tiene permisos (RN-40), por nombre. */
  private async escuelasDe(tx: Transaccion, usuarioId: bigint): Promise<EscuelaDelAdministrador[]> {
    const vinculos = await tx.usuario_escuela.findMany({
      where: { usuario_id: usuarioId, estado: 'activo', escuela: { estado: 'activa' } },
      select: { escuela: { select: { id: true, codigo: true, nombre: true } } },
      orderBy: { escuela: { nombre: 'asc' } },
    });
    return vinculos.map((vinculo) => vinculo.escuela);
  }

  /** En una sola sentencia, para que dos intentos a la vez se cuenten los dos. Con el ingreso bloqueado no suma. */
  private async anotarIntentoFallido(usuarioId: bigint): Promise<void> {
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
  private async ponerEnCeroLosIntentos(
    usuarioId: bigint,
  ): Promise<{ estado: string; mail_verificado: boolean; es_superadmin: boolean } | undefined> {
    const [cuenta] = await this.baseDeDatos.$queryRaw<{ estado: string; mail_verificado: boolean; es_superadmin: boolean }[]>`
      update usuario set intentos_fallidos = 0, bloqueado_hasta = null
      where id = ${usuarioId} and (bloqueado_hasta is null or bloqueado_hasta <= ${this.reloj.ahora()}::timestamptz)
      returning estado, mail_verificado, es_superadmin`;
    return cuenta;
  }
}
