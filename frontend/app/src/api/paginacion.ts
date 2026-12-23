/** La respuesta de un listado (ADR-014). La primera página es la 0. */
export interface Pagina<Fila> {
  datos: Fila[];
  pagina: number;
  tamano: number;
  total: number;
}

/** Cuántas páginas tiene el listado. Sin resultados hay una sola, vacía. */
export function cantidadDePaginas({ total, tamano }: Pick<Pagina<unknown>, 'total' | 'tamano'>): number {
  return Math.max(1, Math.ceil(total / tamano));
}

export function hayPaginaSiguiente(listado: Pagina<unknown>): boolean {
  return listado.pagina + 1 < cantidadDePaginas(listado);
}
