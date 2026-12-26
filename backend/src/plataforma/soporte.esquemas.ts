import { z } from 'zod';
import { esquemaDePagina, esquemaDePaginacion } from '../comun/paginacion.js';

export { esquemaDePaginacion };

/** Los accesos en modo soporte (`GET /plataforma/accesos-soporte`, RN-43). */
export const esquemaDeAccesosDeSoporte = esquemaDePagina(
  z.object({
    id: z.string(),
    usuario: z.string().meta({ description: 'Nombre y apellido, o el mail si no los cargó.' }),
    escuela: z.string(),
    inicio: z.iso.datetime(),
    fin: z.iso.datetime().nullable().meta({ description: 'Nulo: el acceso sigue abierto.' }),
  }),
).meta({ id: 'AccesosDeSoporte' });

export type AccesosDeSoporte = z.infer<typeof esquemaDeAccesosDeSoporte>;
export type Paginacion = z.infer<typeof esquemaDePaginacion>;
