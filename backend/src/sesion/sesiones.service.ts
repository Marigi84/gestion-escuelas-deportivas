import { Injectable } from '@nestjs/common';
import { BaseDeDatos, type Transaccion } from '../comun/base-de-datos.js';
import { crearToken, hashDeToken } from '../comun/cookies.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';

const MINUTO = 60_000;
/** La sesión se cierra tras 30 minutos sin actividad y dura como máximo 8 horas (ADR-011). */
export const INACTIVIDAD_MAXIMA = 30 * MINUTO;
export const DURACION_MAXIMA = 8 * 60 * MINUTO;
/** Para no escribir en la base en cada pedido, la actividad se anota como mucho una vez por minuto. */
const ANOTAR_CADA = MINUTO;

export type Rol = 'admin' | 'tutor' | 'superadmin';

/** Una sesión vigente, ya validada: quién es, con qué rol y en qué escuela trabaja. */
export interface Sesion {
  tokenHash: string;
  usuarioId: bigint;
  rol: Rol;
  /** Nula en el administrador que todavía no eligió la escuela y en el superadministrador, salvo en modo soporte. */
  escuelaId: bigint | null;
  venceEn: Date;
  /** Hasta cambiarla no puede usar nada más (RN-47). */
  debeCambiarContrasena: boolean;
}

/** El superadministrador está adentro de una escuela, solo para consultar (RN-43). */
export const enModoSoporte = ({ rol, escuelaId }: Pick<Sesion, 'rol' | 'escuelaId'>): boolean => rol === 'superadmin' && escuelaId !== null;

export interface SesionCreada {
  token: string;
  venceEn: Date;
}

export interface SesionNueva {
  usuarioId: bigint;
  rol: Rol;
  escuelaId: bigint | null;
  /** El acceso que abrió el modo soporte. Al borrarse la sesión, la base le anota la hora de salida (V12). */
  accesoSoporteId?: bigint;
  /** La hora de la sesión anterior, para no alargar las 8 horas. */
  venceEn?: Date;
}

/** Las sesiones guardadas en la base (ADR-011): crear, buscar y cerrar. */
@Injectable()
export class SesionesService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly reloj: RelojDeNegocio,
  ) {}

  /** Crea una sesión y devuelve el identificador para la cookie. De paso borra las que ya vencieron. */
  async crear(tx: Transaccion, datos: SesionNueva): Promise<SesionCreada> {
    const ahora = this.reloj.ahora();
    const venceEn = datos.venceEn ?? new Date(ahora.getTime() + DURACION_MAXIMA);
    await tx.sesion.deleteMany({
      where: { OR: [{ vence_en: { lte: ahora } }, { ultima_actividad: { lte: this.limiteDeInactividad(ahora) } }] },
    });
    const token = crearToken();
    await tx.sesion.create({
      data: {
        token_hash: hashDeToken(token),
        usuario_id: datos.usuarioId,
        rol: datos.rol,
        escuela_id: datos.escuelaId,
        acceso_soporte_id: datos.accesoSoporteId ?? null,
        creada_en: ahora,
        ultima_actividad: ahora,
        vence_en: venceEn,
      },
    });
    return { token, venceEn };
  }

  /** La sesión de ese identificador si sigue vigente, o `null`. Anota la actividad. */
  async buscar(token: string): Promise<Sesion | null> {
    const ahora = this.reloj.ahora();
    const fila = await this.baseDeDatos.sesion.findFirst({
      where: {
        token_hash: hashDeToken(token),
        vence_en: { gt: ahora },
        ultima_actividad: { gt: this.limiteDeInactividad(ahora) },
        // Si se da de baja al usuario o a la escuela, la sesión deja de servir en el momento.
        usuario: { estado: 'activo' },
        OR: [{ escuela_id: null }, { escuela: { estado: 'activa' } }],
      },
      include: { usuario: { select: { debe_cambiar_contrasena: true } } },
    });
    if (!fila) return null;
    if (ahora.getTime() - fila.ultima_actividad.getTime() >= ANOTAR_CADA) {
      await this.baseDeDatos.sesion.updateMany({ where: { token_hash: fila.token_hash }, data: { ultima_actividad: ahora } });
    }
    return {
      tokenHash: fila.token_hash,
      usuarioId: fila.usuario_id,
      rol: fila.rol as Rol,
      escuelaId: fila.escuela_id,
      venceEn: fila.vence_en,
      debeCambiarContrasena: fila.usuario.debe_cambiar_contrasena,
    };
  }

  /** Cierra una sesión. Si ya no existe, no hace nada. */
  async cerrar(tx: Transaccion, token: string): Promise<void> {
    await tx.sesion.deleteMany({ where: { token_hash: hashDeToken(token) } });
  }

  /** Cierra todas las sesiones del usuario, menos la indicada (ADR-011). */
  async cerrarTodas(tx: Transaccion, usuarioId: bigint, menosEsta?: string): Promise<void> {
    await tx.sesion.deleteMany({ where: { usuario_id: usuarioId, ...(menosEsta === undefined ? {} : { token_hash: { not: menosEsta } }) } });
  }

  /** Cierra las sesiones abiertas en una escuela: todas, al darla de baja, o las de un administrador. */
  async cerrarLasDeEscuela(tx: Transaccion, escuelaId: bigint, usuarioId?: bigint): Promise<void> {
    await tx.sesion.deleteMany({ where: { escuela_id: escuelaId, ...(usuarioId !== undefined && { usuario_id: usuarioId }) } });
  }

  private limiteDeInactividad(ahora: Date): Date {
    return new Date(ahora.getTime() - INACTIVIDAD_MAXIMA);
  }
}
