import { z } from 'zod';
import { textoDeBusqueda } from '../comun/busqueda.js';
import { fecha, identificador, importe, texto } from '../comun/campos.js';
import { esquemaDePagina, esquemaDePaginacion } from '../comun/paginacion.js';

const pesos = z.string().meta({ description: 'Importe con dos decimales, por ejemplo "18000.00".' });
const dia = z.string().meta({ description: 'AAAA-MM-DD.' });
const persona = z.object({ id: z.string(), nombre: z.string(), apellido: z.string() });

const pedido = {
  id: z.string(),
  alumno: persona,
  categoria: z.number().int().meta({ description: 'El año de nacimiento.' }),
  fecha: dia.meta({ description: 'El día del pedido, en hora de Argentina.' }),
  descripcion: z.string().nullable(),
  importe: pesos,
  pagado: pesos,
  saldo: pesos,
  estado: z.enum(['vigente', 'anulado']),
  anulacion: z.object({ por: z.string().nullable().meta({ description: 'Quién lo hizo.' }), en: z.string(), motivo: z.string() }).nullable(),
};

export const esquemaDeListadoDePedidos = esquemaDePagina(z.object(pedido)).meta({ id: 'ListadoDePedidos' });

export const esquemaDePedido = z
  .object({
    ...pedido,
    pagos: z
      .array(z.object({ id: z.string(), fecha: dia, formaDePago: z.string(), importe: pesos }))
      .meta({ description: 'Las partes de cada pago que cancelan este pedido.' }),
  })
  .meta({ id: 'PedidoDeIndumentaria' });

export const esquemaDeFiltroDePedidos = esquemaDePaginacion.extend({
  texto: textoDeBusqueda,
  desde: fecha.optional(),
  hasta: fecha.optional(),
  categoria: z.coerce.number({ error: 'La categoría es un año.' }).int().min(1900, 'La categoría es un año.').max(2200, 'La categoría es un año.').optional(),
});

export const esquemaDePedidoNuevo = z
  .strictObject({
    clave: z.uuid({ error: 'La clave tiene que ser un uuid.' }).meta({ description: 'La genera la aplicación al abrir el formulario: si llega otra vez, no se registra de nuevo.' }),
    alumnoId: identificador,
    fecha,
    importe,
    descripcion: texto(200).nullable().optional(),
  })
  .meta({ id: 'PedidoNuevo' });

export type ListadoDePedidos = z.infer<typeof esquemaDeListadoDePedidos>;
export type Pedido = z.infer<typeof esquemaDePedido>;
export type FiltroDePedidos = z.infer<typeof esquemaDeFiltroDePedidos>;
export type PedidoNuevo = z.infer<typeof esquemaDePedidoNuevo>;
