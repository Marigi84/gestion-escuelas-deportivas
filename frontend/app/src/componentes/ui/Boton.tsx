import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface PropsBoton extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Principal: uno por pantalla, con el color de la escuela. Peligro: lo que no se puede deshacer. */
  variante?: 'principal' | 'secundario' | 'peligro';
  icono?: ReactNode;
  /** Mientras se completa la acción: muestra `textoOcupado` y no se puede volver a tocar. */
  ocupado?: boolean;
  textoOcupado?: string;
}

export function Boton({ variante = 'secundario', icono, ocupado = false, textoOcupado, className = '', disabled, children, type = 'button', ...resto }: PropsBoton) {
  return (
    <button type={type} className={`boton boton--${variante} ${className}`.trim()} disabled={disabled || ocupado} aria-busy={ocupado || undefined} {...resto}>
      {ocupado ? <span className="boton__giro" aria-hidden="true" /> : icono}
      {ocupado && textoOcupado ? textoOcupado : children}
    </button>
  );
}
