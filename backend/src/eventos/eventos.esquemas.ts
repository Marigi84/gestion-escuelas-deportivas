import { z } from 'zod';
import { fecha, identificador, importeOCero, texto } from '../comun/campos.js';
import { esquemaDePagina, esquemaDePaginacion } from '../comun/paginacion.js';

const pesos = z.string().meta({ description: 'Importe con dos decimales, por ejemplo "5000.00".' });
const persona = z.object({ id: z.string(), nombre: z.string(), apellido: z.string() });

const evento = {
  id: z.string(),
  nombre: z.string(),
  fecha: z.string().meta({ description: 'AAAA-MM-DD.' }),
  descripcion: z.string().nullable(),
  precio: pesos.meta({ description: 'El de ahora. Los ya anotados conservan el suyo (RN-56).' }),
  anotados: z.number().int().meta({ description: 'Las inscripciones vigentes.' }),
};

export const esquemaDeEvento = z.object(evento).meta({ id: 'Evento' });
export const esquemaDeListadoDeEventos = esquemaDePagina(z.object(evento)).meta({ id: 'ListadoDeEventos' });
export const esquemaDeFiltroDeEventos = esquemaDePaginacion.extend({ desde: fecha.optional(), hasta: fecha.optional() });

/** El largo de la descripción: en la base no tiene límite. */
export const LARGO_DE_DESCRIPCION = 500;
const datos = {
  nombre: texto(120),
  fecha,
  descripcion: texto(LARGO_DE_DESCRIPCION).nullable(),
  precio: importeOCero,
};

export const esquemaDeEventoNuevo = z.strictObject({ ...datos, descripcion: datos.descripcion.optional() }).meta({ id: 'EventoNuevo' });
export const esquemaDeCambiosDeEvento = z
  .strictObject({ ...datos, precioAnterior: importeOCero.meta({ description: 'El que se mostró. Si cambió mientras tanto, responde 409.' }) })
  .meta({ id: 'CambiosDeEvento' });

const estadoDeInscripcion = z.enum(['vigente', 'anulada']);
const anulacion = z.object({ por: z.string().nullable().meta({ description: 'Quién lo hizo.' }), en: z.string(), motivo: z.string() }).nullable();

const inscripcion = {
  id: z.string(),
  alumno: persona,
  categoria: z.number().int().meta({ description: 'El año de nacimiento.' }),
  precio: pesos.meta({ description: 'El que tenía el evento al anotarlo.' }),
  pagado: pesos,
  saldo: pesos,
  estado: estadoDeInscripcion,
  inscriptaEn: z.string(),
  anulacion,
};

export const esquemaDeInscripcion = z.object(inscripcion).meta({ id: 'Inscripcion' });
export const esquemaDeListadoDeInscripciones = esquemaDePagina(z.object(inscripcion)).meta({ id: 'ListadoDeInscripciones' });
export const esquemaDeFiltroDeInscripciones = esquemaDePaginacion.extend({
  categoria: z.coerce.number({ error: 'La categoría es un año.' }).int().min(1900, 'La categoría es un año.').max(2200, 'La categoría es un año.').optional(),
  estado: estadoDeInscripcion.optional(),
});
export const esquemaDeInscripcionNueva = z.strictObject({ alumnoId: identificador }).meta({ id: 'InscripcionNueva' });

export type Evento = z.infer<typeof esquemaDeEvento>;
export type ListadoDeEventos = z.infer<typeof esquemaDeListadoDeEventos>;
export type FiltroDeEventos = z.infer<typeof esquemaDeFiltroDeEventos>;
export type EventoNuevo = z.infer<typeof esquemaDeEventoNuevo>;
export type CambiosDeEvento = z.infer<typeof esquemaDeCambiosDeEvento>;
export type Inscripcion = z.infer<typeof esquemaDeInscripcion>;
export type ListadoDeInscripciones = z.infer<typeof esquemaDeListadoDeInscripciones>;
export type FiltroDeInscripciones = z.infer<typeof esquemaDeFiltroDeInscripciones>;
export type InscripcionNueva = z.infer<typeof esquemaDeInscripcionNueva>;
