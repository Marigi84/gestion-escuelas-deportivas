import type { Esquemas } from './cliente.ts';

/** El cuerpo de un error de la API (Problem Details, ADR-014). Puede venir incompleto si no lo armó la API. */
export type Problema = Partial<Esquemas['Problema']>;

const MENSAJE_GENERAL = 'Ocurrió un error inesperado. Probá de nuevo.';

/** El mensaje con el código de la regla, si lo hay: "La forma de pago no está habilitada en la escuela. (RN-11)". */
export function mensajeConCodigo(mensaje: string, codigo?: string): string {
  return codigo ? `${mensaje} (${codigo})` : mensaje;
}

/** La API respondió con un error. `message` ya es el texto para mostrar, con el código de la regla. */
export class ErrorDeApi extends Error {
  readonly estado: number;
  /** La regla que no se cumplió, por ejemplo "RN-12". */
  readonly codigo?: string;

  constructor(estado: number, problema?: Problema) {
    super(mensajeConCodigo(problema?.detail ?? problema?.title ?? MENSAJE_GENERAL, problema?.codigo));
    this.name = 'ErrorDeApi';
    this.estado = estado;
    this.codigo = problema?.codigo;
  }
}

/** El texto para mostrarle a la persona, sea un error de la API, un corte de la red u otra falla. */
export function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorDeApi) return error.message;
  // `fetch` falla con TypeError cuando el pedido no llega, y con AbortError o TimeoutError si se cortó por tiempo.
  const nombre = error instanceof Error || error instanceof DOMException ? error.name : '';
  if (['TypeError', 'AbortError', 'TimeoutError'].includes(nombre)) {
    return 'No se pudo conectar con el servidor. Revisá la conexión y probá de nuevo.';
  }
  return MENSAJE_GENERAL;
}
