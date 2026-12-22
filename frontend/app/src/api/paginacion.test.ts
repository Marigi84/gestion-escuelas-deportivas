import { describe, expect, it } from 'vitest';
import { cantidadDePaginas, hayPaginaSiguiente } from './paginacion.ts';

const listado = (pagina: number, total: number) => ({ datos: [], pagina, tamano: 50, total });

describe('paginación', () => {
  it('cuenta las páginas, y sin resultados hay una', () => {
    expect([0, 1, 50, 51, 100].map((total) => cantidadDePaginas(listado(0, total)))).toEqual([1, 1, 1, 2, 2]);
  });

  it('la primera página es la 0', () => {
    expect(hayPaginaSiguiente(listado(0, 51))).toBe(true);
    expect(hayPaginaSiguiente(listado(1, 51))).toBe(false);
    expect(hayPaginaSiguiente(listado(0, 0))).toBe(false);
  });
});
