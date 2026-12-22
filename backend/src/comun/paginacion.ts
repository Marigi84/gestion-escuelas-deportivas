import { z } from 'zod';

/** Tamaño máximo de una página (RNF-02). */
export const TAMANO_MAXIMO = 100;

/** `?pagina=0&tamano=50`, para los listados (ADR-014). La primera página es la 0. */
export const esquemaDePaginacion = z.object({
  pagina: z.coerce.number({ error: 'Tiene que ser un número.' }).int().min(0, 'La primera página es la 0.').default(0),
  tamano: z.coerce
    .number({ error: 'Tiene que ser un número.' })
    .int()
    .min(1, 'El tamaño mínimo es 1.')
    .max(TAMANO_MAXIMO, `El tamaño máximo es ${TAMANO_MAXIMO}.`)
    .default(50),
});

export type Paginacion = z.infer<typeof esquemaDePaginacion>;

/** La respuesta de un listado: los datos de la página, cuál es, su tamaño y el total de filas (ADR-014). */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- el tipo exacto lo da Zod
export function esquemaDePagina<Fila extends z.ZodType>(fila: Fila) {
  return z.object({
    datos: z.array(fila),
    pagina: z.number().int(),
    tamano: z.number().int(),
    total: z.number().int(),
  });
}
