import { useOutletContext } from 'react-router';
import type { Esquemas } from '../../api/cliente.ts';

export type Ficha = Esquemas['FichaDeAlumno'];

export interface ContextoDeFicha {
  ficha: Ficha;
  /** Cada cambio devuelve la ficha completa: se muestra esa, sin volver a pedirla. */
  alCambiar: (ficha: Ficha) => void;
}

export const debe = ({ deuda }: Ficha): boolean => Number(deuda.total) > 0;

/** La ficha que se está viendo, para cada pestaña. */
export const useFicha = (): ContextoDeFicha => useOutletContext<ContextoDeFicha>();
