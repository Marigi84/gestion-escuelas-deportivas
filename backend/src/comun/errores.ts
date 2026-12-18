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
