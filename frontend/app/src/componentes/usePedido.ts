import { useCallback, useEffect, useState } from 'react';

export type Pedido<T> = { reintentar: () => void } & (
  | { estado: 'cargando' }
  | { estado: 'listo'; datos: T }
  | { estado: 'error'; error: unknown }
);

type Resultado<T> = { pedir: () => Promise<T>; intento: number } & ({ datos: T } | { error: unknown });

/**
 * Pide datos al abrir una pantalla y cada vez que cambia `pedir` (va con `useCallback`, con los filtros como
 * dependencias). Si llega tarde la respuesta de un pedido anterior, se ignora.
 */
export function usePedido<T>(pedir: () => Promise<T>): Pedido<T> {
  const [intento, setIntento] = useState(0);
  const [resultado, setResultado] = useState<Resultado<T> | null>(null);
  const reintentar = useCallback(() => setIntento((n) => n + 1), []);

  useEffect(() => {
    let vigente = true;
    pedir().then(
      (datos) => vigente && setResultado({ pedir, intento, datos }),
      (error: unknown) => vigente && setResultado({ pedir, intento, error }),
    );
    return () => {
      vigente = false;
    };
  }, [pedir, intento]);

  if (!resultado || resultado.pedir !== pedir || resultado.intento !== intento) return { estado: 'cargando', reintentar };
  return 'datos' in resultado
    ? { estado: 'listo', datos: resultado.datos, reintentar }
    : { estado: 'error', error: resultado.error, reintentar };
}
