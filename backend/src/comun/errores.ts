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
