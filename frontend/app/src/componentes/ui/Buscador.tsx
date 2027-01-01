import { useEffect, useRef, useState } from 'react';
import { Campo } from './Campo.tsx';

interface PropsBuscador {
  etiqueta: string;
  ayuda?: string;
  error?: string | null;
  inicial?: string;
  /** Con lo escrito, sin espacios de más. Tiene que ser estable (`useCallback`). */
  alBuscar: (texto: string) => void;
}

/** Cuánto se espera después de la última tecla, para no pedir una búsqueda por letra. */
const ESPERA = 300;

/** Busca sola mientras se escribe. */
export function Buscador({ etiqueta, ayuda, error, inicial = '', alBuscar }: PropsBuscador) {
  const [escrito, setEscrito] = useState(inicial);
  const buscado = useRef(inicial);

  useEffect(() => {
    const texto = escrito.trim();
    if (texto === buscado.current) return;
    const espera = setTimeout(() => {
      buscado.current = texto;
      alBuscar(texto);
    }, ESPERA);
    return () => clearTimeout(espera);
  }, [escrito, alBuscar]);

  return (
    <Campo etiqueta={etiqueta} ayuda={ayuda} error={error}>
      {(c) => <input {...c} type="search" autoComplete="off" maxLength={100} value={escrito} onChange={(e) => setEscrito(e.target.value)} />}
    </Campo>
  );
}
