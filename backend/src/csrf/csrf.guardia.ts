import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { TokenCsrfError } from '../comun/errores.js';
import { leerTokenDeCookie } from '../comun/cookies.js';
import { coinciden, cookieCsrf, ENCABEZADO_CSRF } from './csrf.js';

const SOLO_LECTURA = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Protección CSRF (ADR-011): un pedido que modifica datos tiene que traer en un encabezado el mismo token que
 * está en la cookie. Otro sitio puede hacer que el navegador mande la cookie, pero no puede leer el token ni
 * agregar el encabezado, así que su pedido se rechaza con 403.
 */
@Injectable()
export class GuardiaCsrf implements CanActivate {
  constructor(@Inject(CONFIGURACION) private readonly configuracion: Configuracion) {}

  canActivate(contexto: ExecutionContext): boolean {
    const pedido = contexto.switchToHttp().getRequest<Request>();
    if (SOLO_LECTURA.has(pedido.method)) return true;

    const cookie = leerTokenDeCookie(pedido, cookieCsrf(this.configuracion).nombre);
    const encabezado = pedido.get(ENCABEZADO_CSRF);
    if (!cookie || !encabezado || !coinciden(cookie, encabezado)) throw new TokenCsrfError();
    return true;
  }
}
