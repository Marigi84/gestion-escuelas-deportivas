import { Prisma } from '../generado/prisma/client.js';

/** Una regla de negocio no se cumple. Se responde 422 con su código (ADR-014). */
export class ReglaDeNegocioError extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = 'ReglaDeNegocioError';
  }
}

/** El pedido necesita una sesión iniciada. Se responde 401. */
export class NoAutenticadoError extends Error {
  constructor(mensaje = 'No hay una sesión iniciada.') {
    super(mensaje);
    this.name = 'NoAutenticadoError';
  }
}

/** Hay sesión, pero no alcanza para lo que se pide: es de otro rol o falta elegir la escuela. Se responde 403. */
export class AccesoDenegadoError extends Error {
  constructor(
    mensaje = 'Tu usuario no tiene permiso para esto.',
    readonly codigo?: string,
  ) {
    super(mensaje);
    this.name = 'AccesoDenegadoError';
  }
}

/** El pedido choca con el estado actual de los datos. Se responde 409. */
export class ConflictoError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ConflictoError';
  }
}

/** Lo pedido no existe, o es de otra escuela (ADR-014: no se revela cuál). Se responde 404. */
export class NoEncontradoError extends Error {
  constructor(mensaje = 'No existe el recurso pedido.') {
    super(mensaje);
    this.name = 'NoEncontradoError';
  }
}

/** Un servicio externo no responde o no está configurado. Se responde 503. */
export class ServicioNoDisponibleError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ServicioNoDisponibleError';
  }
}

/** Un pedido que modifica datos llegó sin el token CSRF, o con uno que no corresponde (ADR-011). Se responde 403. */
export class TokenCsrfError extends Error {
  /** La aplicación web lo usa para distinguirlo de una falta de permiso: pide otro token y reintenta. */
  readonly codigo = 'CSRF';

  constructor(mensaje = 'Falta el token de seguridad del pedido o ya no es válido.') {
    super(mensaje);
    this.name = 'TokenCsrfError';
  }
}

/** La base rechazó una clave repetida (23505). En una consulta escrita a mano, Prisma lo avisa como P2010 con ese código adentro. */
export function esRepetido(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2002' || JSON.stringify(error.meta ?? {}).includes('23505') || error.message.includes('23505'));
}

/** La transacción pasó su límite de tiempo y se deshizo, por ejemplo porque esperaba a otra más larga (abrir el mes). */
export function esDemora(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2028';
}
