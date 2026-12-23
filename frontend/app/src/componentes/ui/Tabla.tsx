import type { Key, ReactNode } from 'react';

export interface Columna<F> {
  titulo: string;
  celda: (fila: F) => ReactNode;
  /** Importes y cantidades: alineados a la derecha, con todas las cifras del mismo ancho. */
  numero?: boolean;
}

interface PropsTabla<F> {
  titulo: string;
  columnas: Columna<F>[];
  filas: F[];
  claveDe: (fila: F) => Key;
}

/**
 * Tabla en computadora; en celular, cada fila pasa a ser una tarjeta con el título de la columna al lado del dato.
 * Los roles van escritos porque algunos navegadores dejan de tratarla como tabla cuando cambia el `display`.
 */
export function Tabla<F>({ titulo, columnas, filas, claveDe }: PropsTabla<F>) {
  const clase = (c: Columna<F>) => (c.numero ? 'tabla__numero' : undefined);
  return (
    <table className="tabla" role="table">
      <caption>{titulo}</caption>
      <thead role="rowgroup">
        <tr role="row">
          {columnas.map((c) => (
            <th key={c.titulo} scope="col" role="columnheader" className={clase(c)}>
              {c.titulo}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {filas.map((f) => (
          <tr key={claveDe(f)} role="row">
            {columnas.map((c) => (
              <td key={c.titulo} role="cell" data-titulo={c.titulo} className={clase(c)}>
                {c.celda(f)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
