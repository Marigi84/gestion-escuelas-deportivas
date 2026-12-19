import type { AlumnoCopia, Concepto, EstadoOperacion } from '../sin-conexion/tipos.ts';

export const NOMBRE_DE_ESTADO: Record<EstadoOperacion, string> = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  en_espera: 'En espera de revisión',
  requiere_confirmacion: 'Posible duplicado: confirmar',
  rechazado: 'Rechazado',
};

export const NOMBRE_DE_CONCEPTO: Record<Concepto, string> = {
  cuotas: 'Cuotas',
  evento: 'Evento',
  indumentaria: 'Indumentaria',
};

export function nombreCompleto(alumno: AlumnoCopia): string {
  return `${alumno.apellido}, ${alumno.nombre}`;
}
