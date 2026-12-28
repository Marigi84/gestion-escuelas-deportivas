import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Los filtros y la página de un listado, guardados en la dirección: al volver de una ficha, el listado queda como
 * estaba. Cambiar un filtro vuelve a la primera página, que en la dirección es la 1 y en la API la 0.
 */
export function useFiltros() {
  const [parametros, setParametros] = useSearchParams();
  const escrita = Number(parametros.get('pagina') ?? 1);

  const poner = useCallback(
    (nombre: string, valor: string) =>
      setParametros(
        (anteriores) => {
          const nuevos = new URLSearchParams(anteriores);
          if (nombre !== 'pagina') nuevos.delete('pagina');
          if (valor) nuevos.set(nombre, valor);
          else nuevos.delete(nombre);
          return nuevos;
        },
        { replace: true },
      ),
    [setParametros],
  );
  const irAPagina = useCallback((pagina: number) => poner('pagina', pagina > 0 ? String(pagina + 1) : ''), [poner]);

  return {
    filtro: (nombre: string) => parametros.get(nombre) ?? '',
    pagina: Number.isInteger(escrita) && escrita > 0 ? escrita - 1 : 0,
    poner,
    irAPagina,
    /** Va en el `state` del enlace a cada ficha: con eso, "Volver" trae el listado con sus filtros. */
    paraVolver: { filtros: parametros.toString() },
  };
}
