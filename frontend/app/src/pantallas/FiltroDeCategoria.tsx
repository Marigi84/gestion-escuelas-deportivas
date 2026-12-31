import { api, datosDe } from '../api/cliente.ts';
import { Campo } from '../componentes/ui/Campo.tsx';
import { usePedido } from '../componentes/usePedido.ts';

const pedirCategorias = () => datosDe(api.GET('/api/v1/categorias'));

/** El filtro por año de nacimiento de un listado. */
export function FiltroDeCategoria({ valor, alElegir }: { valor: string; alElegir: (categoria: string) => void }) {
  const categorias = usePedido(pedirCategorias);
  const opciones = categorias.estado === 'listo' ? categorias.datos.categorias.map((c) => String(c.categoria)) : [];
  return (
    <Campo etiqueta="Categoría">
      {(c) => (
        <select {...c} value={valor} onChange={(e) => alElegir(e.target.value)}>
          <option value="">Todas</option>
          {/* La elegida está aunque las categorías no hayan llegado. */}
          {[...new Set([...opciones, ...(valor ? [valor] : [])])].map((categoria) => <option key={categoria} value={categoria}>{categoria}</option>)}
        </select>
      )}
    </Campo>
  );
}

/** La categoría escrita en la dirección, si es un año. */
export const comoCategoria = (texto: string): string => (/^(19|20|21)\d\d$/.test(texto) ? texto : '');
