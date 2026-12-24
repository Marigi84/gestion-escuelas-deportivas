import { useEffect, useId, useRef, type ReactNode } from 'react';

interface PropsDialogo {
  abierto: boolean;
  /** La acción, en forma de pregunta: "¿Anular este pago?". */
  titulo: string;
  alCerrar: () => void;
  children: ReactNode;
  /** Los botones, si no van adentro de un formulario. Primero el que no cambia nada, que recibe el foco al abrir. */
  acciones?: ReactNode;
}

/** Diálogo de confirmación. El elemento `dialog` retiene el foco, se cierra con Escape y devuelve el foco al cerrar. */
export function Dialogo({ abierto, titulo, alCerrar, children, acciones }: PropsDialogo) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={id}
      // Con Escape cierra React, no el navegador: el evento `close` llega después y, si en el medio
      // se volvió a abrir, el diálogo quedaría cerrado con el estado en abierto.
      onCancel={(e) => {
        e.preventDefault();
        alCerrar();
      }}
      onClose={(e) => {
        if (!e.currentTarget.open) alCerrar();
      }}
      className="dialogo"
    >
      {abierto && (
        <>
          <h2 id={id}>{titulo}</h2>
          {children}
          {acciones && <div className="acciones">{acciones}</div>}
        </>
      )}
    </dialog>
  );
}
