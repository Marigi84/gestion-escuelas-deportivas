import type { Esquemas } from '../api/cliente.ts';

/** Tipos de lo que el dispositivo guarda para trabajar sin conexión (ADR-011, ADR-012). */

/** Los conceptos que acepta `POST /api/v1/pagos` (RN-14). */
export type Concepto = Esquemas['Concepto'];
export type AlumnoCopia = Esquemas['AlumnoCopia'];

/** Copia de la escuela que baja `GET /api/v1/copia-escuela`: lo mínimo para cobrar. NUNCA lleva datos de salud (ADR-012). */
export type CopiaEscuela = Esquemas['CopiaEscuela'];

/** Lo que se guarda en la tabla `copia`. */
export interface RegistroCopia {
  escuela: string;
  datos: CopiaEscuela;
  /** Cuándo se descargó, en ISO. De acá salen los 7 días de vencimiento. */
  actualizadaEn: string;
}

/**
 * Una parte del pago: cuánto va a qué alumno y a qué concepto. Los importes son decimales como texto.
 * `referenciaId` (la deuda de la copia) queda solo en el dispositivo: no se manda al servidor.
 */
export interface ParteDePago {
  alumnoId: string;
  concepto: Concepto;
  referenciaId: string;
  importe: string;
}

/** Lo que carga el administrador. Importes como texto decimal, nunca como número de punto flotante. */
export interface DatosPago {
  formaPagoId: number;
  /** AAAA-MM-DD */
  fechaPago: string;
  importe: string;
  descripcion?: string;
  partes: ParteDePago[];
}

export type EstadoOperacion = 'pendiente' | 'confirmado' | 'en_espera' | 'requiere_confirmacion' | 'rechazado';

/** Un pago en la bandeja de salida. La clave es el uuid de la operación y no cambia en los reintentos. */
export interface OperacionBandeja {
  id: string;
  escuela: string;
  /** Quién lo cargó: el `usuarioId` de la sesión. */
  usuario: string;
  /** Número creciente: el orden de carga, que es el orden de envío. */
  orden: number;
  /** Hora del dispositivo en que se cargó, en ISO. */
  cargadoEn: string;
  pago: DatosPago;
  /** Si se cargó sin conexión. Si el primer envío falla también cuenta como sin conexión (operacion.sin_conexion). */
  sinConexion: boolean;
  estado: EstadoOperacion;
  motivo?: string;
  /** Código de la regla de negocio que informó el servidor, p. ej. "RN-11". */
  codigo?: string;
  intentos: number;
  ultimoIntentoEn?: string;
  respuesta?: unknown;
  confirmarPosibleDuplicado?: boolean;
}
