import { useEffect, useRef, type ReactNode } from 'react';
import { IconoCerrar } from './Iconos';

interface Props {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  className?: string;
  children: ReactNode;
}

/** Ventana modal nativa: se cierra con Esc, con el botón o tocando afuera. */
export function Dialogo({ abierto, alCerrar, titulo, className = '', children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d || typeof d.showModal !== 'function') return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      className={`dialogo ${className}`}
      aria-label={titulo}
      onClose={alCerrar}
      onClick={(e) => e.target === ref.current && alCerrar()}
    >
      {abierto && (
        <div className="dialogo__cuerpo">
          <button type="button" className="dialogo__cerrar" onClick={alCerrar} aria-label="Cerrar">
            <IconoCerrar />
          </button>
          {children}
        </div>
      )}
    </dialog>
  );
}
