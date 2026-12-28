import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { leerTokenDeCookie } from '../comun/cookies.js';
import { AccesoDenegadoError, NoAutenticadoError } from '../comun/errores.js';
import { nombreDeLaCookie } from './cookie-de-sesion.js';
import { enModoSoporte, type Rol, type Sesion, SesionesService } from './sesiones.service.js';

const ACCESO = 'acceso';
type Acceso = 'sin-sesion' | 'cualquier-sesion' | Rol;

/** El endpoint no pide sesión: salud, token CSRF, iniciar sesión y lo público. */
export const SinSesion = (): MethodDecorator & ClassDecorator => SetMetadata(ACCESO, 'sin-sesion' satisfies Acceso);
/** Alcanza con cualquier sesión, aunque todavía no tenga escuela. */
export const CualquierSesion = (): MethodDecorator & ClassDecorator => SetMetadata(ACCESO, 'cualquier-sesion' satisfies Acceso);
/** Solo ese rol. El administrador no hace falta indicarlo: es lo que se pide si no se dice nada. */
export const SoloRol = (rol: Rol): MethodDecorator & ClassDecorator => SetMetadata(ACCESO, rol satisfies Acceso);

const EN_SOPORTE = 'en-soporte';
/** Se puede usar en modo soporte aunque no sea una consulta: salir de él y cerrar la sesión. */
export const PermitidoEnSoporte = (): MethodDecorator => SetMetadata(EN_SOPORTE, true);

const SIN_SOPORTE = 'sin-soporte';
/** Ni siquiera se puede consultar en modo soporte: los datos de salud son solo de la escuela (RN-26, RNF-10). */
export const ProhibidoEnSoporte = (): ClassDecorator => SetMetadata(SIN_SOPORTE, true);

type PedidoConSesion = Request & { sesion?: Sesion };

/**
 * Control de acceso de todos los endpoints (ADR-011). Si un endpoint no indica nada, exige un administrador con una
 * escuela activa: olvidarse de protegerlo lo deja cerrado, no abierto. La escuela sale siempre de la sesión.
 *
 * En modo soporte el superadministrador consulta lo mismo que el administrador, y todo lo que modifica se rechaza (RN-43).
 * Los datos de salud no se consultan.
 */
@Injectable()
export class GuardiaDeSesion implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sesiones: SesionesService,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const acceso = this.reflector.getAllAndOverride<Acceso | undefined>(ACCESO, [contexto.getHandler(), contexto.getClass()]) ?? 'admin';
    if (acceso === 'sin-sesion') return true;

    const pedido = contexto.switchToHttp().getRequest<PedidoConSesion>();
    const token = leerTokenDeCookie(pedido, nombreDeLaCookie(this.configuracion));
    const sesion = token === null ? null : await this.sesiones.buscar(token);
    if (!sesion) throw new NoAutenticadoError();
    pedido.sesion = sesion;

    const soporte = enModoSoporte(sesion);
    if (soporte && !['GET', 'HEAD'].includes(pedido.method) && !this.reflector.get<boolean | undefined>(EN_SOPORTE, contexto.getHandler())) {
      throw new AccesoDenegadoError('En modo soporte solo se puede consultar.', 'RN-43');
    }

    if (soporte && this.reflector.get<boolean | undefined>(SIN_SOPORTE, contexto.getClass())) {
      throw new AccesoDenegadoError('En modo soporte no se ven los datos de salud.', 'RN-26');
    }

    if (acceso === 'cualquier-sesion') return true;
    if (sesion.debeCambiarContrasena) throw new AccesoDenegadoError('Antes de seguir, cambiá tu contraseña.', 'RN-47');
    if (sesion.rol !== acceso && !(soporte && acceso === 'admin')) throw new AccesoDenegadoError();
    if (acceso === 'admin' && sesion.escuelaId === null) throw new AccesoDenegadoError('Falta elegir la escuela.');
    return true;
  }
}

function sesionDelPedido(contexto: ExecutionContext): Sesion {
  const { sesion } = contexto.switchToHttp().getRequest<PedidoConSesion>();
  if (!sesion) throw new NoAutenticadoError();
  return sesion;
}

/** Parámetro con la sesión del pedido. */
export const SesionDelPedido = createParamDecorator((_: unknown, contexto: ExecutionContext) => sesionDelPedido(contexto));

/** Parámetro con la escuela activa y el usuario, para `BaseDeDatos.enEscuela`. */
export const Contexto = createParamDecorator((_: unknown, contexto: ExecutionContext): ContextoDeEscuela => {
  const { escuelaId, usuarioId } = sesionDelPedido(contexto);
  if (escuelaId === null) throw new AccesoDenegadoError('Falta elegir la escuela.');
  return { escuelaId, usuarioId };
});
