import type { ReactNode } from 'react';
import { AvisoDeError } from '../AvisoDeError.tsx';
import { Boton } from './Boton.tsx';

/** Carga: filas grises mientras llegan los datos. */
export function Cargando({ texto = 'Cargando…', filas = 3 }: { texto?: string; filas?: number }) {
  return (
    <div className="esqueleto" role="status">
      <span className="solo-lectores">{texto}</span>
      {Array.from({ length: filas }, (_, i) => (
        <span key={i} className="esqueleto__fila" aria-hidden="true" />
      ))}
    </div>
  );
}

/** Vacío: qué falta y qué hacer, con las acciones sugeridas. */
export function Vacio({ titulo, children, acciones }: { titulo: string; children: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="vacio">
      <p className="vacio__titulo">{titulo}</p>
      <p>{children}</p>
      {acciones && <div className="acciones">{acciones}</div>}
    </div>
  );
}

/** Error al cargar un listado o un panel: qué pasó, con el código de la regla si lo hay, y reintentar. */
export function ErrorAlCargar({ error, alReintentar }: { error: unknown; alReintentar: () => void }) {
  return (
    <div>
      <AvisoDeError error={error} />
      <Boton onClick={alReintentar}>Reintentar</Boton>
    </div>
  );
}
