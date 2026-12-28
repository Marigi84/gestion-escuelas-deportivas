import type { TipoAviso } from '../componentes/ui/Aviso.tsx';
import type { Concepto, EstadoOperacion } from '../sin-conexion/tipos.ts';

export const NOMBRE_DE_ESTADO: Record<EstadoOperacion, string> = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  en_espera: 'En espera de revisión',
  requiere_confirmacion: 'Posible duplicado: confirmar',
  rechazado: 'Rechazado',
};

/** Con qué color e ícono se muestra cada estado. */
export const TIPO_DE_ESTADO: Record<EstadoOperacion, TipoAviso> = {
  pendiente: 'info',
  confirmado: 'ok',
  en_espera: 'atencion',
  requiere_confirmacion: 'atencion',
  rechazado: 'error',
};

export const NOMBRE_DE_CONCEPTO: Record<Concepto, string> = {
  cuotas: 'Cuotas',
  evento: 'Evento',
  indumentaria: 'Indumentaria',
};

export function nombreCompleto({ apellido, nombre }: { apellido: string; nombre: string }): string {
  return `${apellido}, ${nombre}`;
}
