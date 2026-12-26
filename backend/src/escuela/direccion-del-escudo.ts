/** Dónde se baja el escudo. El nombre del archivo es al azar y cambia con cada escudo, así que se puede guardar en caché. */
export function direccionDelEscudo(codigo: string, ruta: string | null | undefined): string | null {
  return ruta ? `/api/v1/publico/escudos/${codigo}/${ruta.split('/').at(-1)}` : null;
}
