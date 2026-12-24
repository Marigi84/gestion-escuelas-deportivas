import { cantidadDePaginas, hayPaginaSiguiente, type Pagina } from '../../api/paginacion.ts';
import { Boton } from './Boton.tsx';

/** Anterior y siguiente de un listado. Con una sola página no se muestra. */
export function Paginador({ listado, alCambiar }: { listado: Pagina<unknown>; alCambiar: (pagina: number) => void }) {
  const paginas = cantidadDePaginas(listado);
  if (paginas === 1) return null;
  return (
    <nav className="acciones paginador" aria-label="Páginas">
      <Boton disabled={listado.pagina === 0} onClick={() => alCambiar(listado.pagina - 1)}>Anterior</Boton>
      <span role="status">Página {listado.pagina + 1} de {paginas}</span>
      <Boton disabled={!hayPaginaSiguiente(listado)} onClick={() => alCambiar(listado.pagina + 1)}>Siguiente</Boton>
    </nav>
  );
}
