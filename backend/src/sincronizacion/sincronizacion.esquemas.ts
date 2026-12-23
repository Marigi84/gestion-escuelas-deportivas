import { z } from 'zod';
import { CONCEPTOS } from '../pagos/pagos.esquemas.js';

/** Lo que se cobra: los mismos conceptos que acepta `POST /pagos` (restricción ck_pago_concepto). */
const concepto = z.enum(CONCEPTOS).meta({ id: 'Concepto' });

const esquemaDeDeuda = z
  .object({
    concepto,
    referenciaId: z.string().meta({
      description:
        'Identifica la deuda dentro de la copia, por ejemplo "cuota-12" o "inscripcion-2". Solo sirve en el dispositivo.',
    }),
    descripcion: z.string(),
    saldo: z.string().meta({ description: 'Importe decimal como texto, por ejemplo "27000.00" (ADR-014).' }),
  })
  .meta({ id: 'DeudaCopia' });

const esquemaDeAlumno = z
  .object({
    id: z.string(),
    nombre: z.string(),
    apellido: z.string(),
    categoria: z.string().meta({ description: 'Año de nacimiento (RN-35).' }),
    grupoFamiliarId: z.string().nullable(),
    activo: z.boolean().meta({ description: '`false` si se dio de baja: igual puede pagar lo que debe (RN-32).' }),
    deuda: z.array(esquemaDeDeuda),
  })
  .meta({ id: 'AlumnoCopia' });

const esquemaDeFormaPago = z.object({ id: z.number().int(), nombre: z.string() }).meta({ id: 'FormaPagoCopia' });

/** La copia de la escuela para usar sin conexión (ADR-012). NUNCA lleva datos de salud (RN-26). */
export const esquemaDeCopiaEscuela = z
  .object({
    escuela: z.object({ codigo: z.string(), nombre: z.string() }),
    generadaEn: z.string(),
    alumnos: z.array(esquemaDeAlumno),
    formasPago: z.array(esquemaDeFormaPago),
  })
  .meta({ id: 'CopiaEscuela' });

export type ConceptoDeDeuda = z.infer<typeof concepto>;
export type DeudaCopia = z.infer<typeof esquemaDeDeuda>;
export type FormaPagoCopia = z.infer<typeof esquemaDeFormaPago>;
export type CopiaEscuela = z.infer<typeof esquemaDeCopiaEscuela>;
