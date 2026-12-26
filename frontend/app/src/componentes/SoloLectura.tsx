import type { ReactNode } from 'react';
import { useSesion } from '../sesion/contexto.ts';

/**
 * Lo que está adentro modifica datos de la escuela. En modo soporte se ve igual, pero apagado y sin botones (RN-43).
 * El servidor lo rechaza de todos modos.
 */
export function SoloLecturaEnSoporte({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  const { sesion } = useSesion();
  if (!sesion?.modoSoporte) return children;
  return <fieldset className="solo-lectura" aria-label={`${etiqueta} (solo lectura)`} disabled>{children}</fieldset>;
}
