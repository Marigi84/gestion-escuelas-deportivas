import { ConflictoError, ReglaDeNegocioError } from '../comun/errores.js';
import type { Celda } from './planillas-de-google.js';
import { type DatosDePreinscripcion, esquemaDeDatosDePreinscripcion, type Importacion } from './preinscripciones.esquemas.js';

/** Una pregunta del formulario: el título que se le pide a la escuela y otras formas comunes de escribirlo. */
interface Pregunta {
  titulo: string;
  otros?: string[];
  opcional?: boolean;
}

const MARCA_TEMPORAL = { titulo: 'Marca temporal', otros: ['Timestamp', 'Fecha y hora'] };

const DEL_ALUMNO = {
  nombre: { titulo: 'Nombre del alumno' },
  apellido: { titulo: 'Apellido del alumno' },
  dni: { titulo: 'DNI del alumno' },
  fechaNacimiento: { titulo: 'Fecha de nacimiento del alumno', otros: ['Fecha de nacimiento'] },
  domicilio: { titulo: 'Domicilio del alumno', otros: ['Domicilio', 'Dirección del alumno'] },
  escuelaAsiste: { titulo: 'Escuela a la que asiste', opcional: true },
} satisfies Record<string, Pregunta>;

const DE_SALUD = {
  alergias: { titulo: 'Alergias', opcional: true },
  condicionesMedicas: { titulo: 'Condiciones médicas', opcional: true },
} satisfies Record<string, Pregunta>;

/** Las preguntas de cada tutor. Las del segundo son iguales y toda su sección es opcional. */
const delTutor = (quien: string, opcional: boolean): Record<keyof DatosDePreinscripcion['tutores'][number], Pregunta> => ({
  nombre: { titulo: `Nombre ${quien}`, opcional },
  apellido: { titulo: `Apellido ${quien}`, opcional },
  dni: { titulo: `DNI ${quien}`, opcional },
  parentesco: { titulo: `Parentesco ${quien}`, otros: [`Parentesco ${quien} con el alumno`], opcional },
  telefono: { titulo: `WhatsApp ${quien}`, otros: [`Teléfono ${quien}`, `Teléfono o WhatsApp ${quien}`], opcional },
  mail: { titulo: `Mail ${quien}`, otros: [`Correo ${quien}`, `Email ${quien}`, `Correo electrónico ${quien}`], opcional: true },
  telefonoEmergencia: { titulo: `Teléfono de emergencia ${quien}`, otros: quien === 'del tutor' ? ['Teléfono de emergencia'] : [], opcional: true },
});

const TUTORES = [delTutor('del tutor', false), delTutor('del segundo tutor', true)];

/** Sin mayúsculas, acentos, signos ni aclaraciones: "DNI del/la tutor/a (sin puntos)" es "dni del tutor". */
const simplificar = (titulo: string): string =>
  titulo
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}|\(.*?\)|\/\p{L}{1,3}\b/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

type Fila = readonly (Celda | undefined)[];

const DIA = 86_400_000;
/** El día 0 de las planillas de Google es el 30/12/1899. */
const ORIGEN = Date.UTC(1899, 11, 30);
const ULTIMO_DIA = 2_958_465; // 31/12/9999

const esFecha = (valor: Celda | undefined): valor is number => typeof valor === 'number' && valor >= 1 && valor <= ULTIMO_DIA;

/** Vacío es nulo. Un DNI o un teléfono pueden venir como número. */
const comoTexto = (valor: Celda | undefined): string | null => (valor === undefined ? null : String(valor).trim() || null);

/** Una fecha de la planilla, o escrita como día/mes/año si la pregunta era de texto. */
function comoFecha(valor: Celda | undefined): string | null {
  if (esFecha(valor)) return new Date(ORIGEN + Math.floor(valor) * DIA).toISOString().slice(0, 10);
  const [, dia = '', mes = '', anio = ''] = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(comoTexto(valor) ?? '') ?? [];
  return anio ? `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}` : comoTexto(valor);
}

export interface Respuesta {
  /** Identifica la respuesta para no importarla dos veces, aunque la planilla se ordene o se borren filas. */
  origen: string;
  recibidaEn: Date;
  datos: DatosDePreinscripcion;
}

type RespuestaConProblemas = Importacion['conProblemas'][number];

/** Las respuestas del formulario de una escuela, leídas de su planilla (RN-25, RN-26). */
export class Respuestas {
  private readonly titulos: string[];

  constructor(
    private readonly planillaId: string,
    private readonly filas: Fila[],
    /** AAAA-MM-DD, para controlar la fecha de nacimiento. */
    private readonly hoy: string,
  ) {
    this.titulos = (filas[0] ?? []).map((titulo) => simplificar(String(titulo ?? '')));
    this.controlarPreguntas();
  }

  private columna({ titulo, otros = [] }: Pregunta): number {
    const nombres = [titulo, ...otros].map(simplificar);
    return this.titulos.findIndex((uno) => nombres.includes(uno));
  }

  private controlarPreguntas(): void {
    if (this.titulos.length === 0) throw new ConflictoError('La planilla está vacía. Vinculá el formulario a esta planilla desde su pestaña Respuestas.');
    const faltan = [MARCA_TEMPORAL, ...Object.values(DEL_ALUMNO), ...Object.values(TUTORES[0] ?? {})].filter(
      (pregunta: Pregunta) => !pregunta.opcional && this.columna(pregunta) === -1,
    );
    if (faltan.length > 0) {
      const nombres = faltan.map(({ titulo }) => `“${titulo}”`).join(', ');
      throw new ReglaDeNegocioError('RN-26', `A la planilla ${faltan.length === 1 ? 'le falta la columna' : 'le faltan las columnas'} ${nombres}. Revisá los títulos de las preguntas del formulario, y que las respuestas estén en la primera hoja.`);
    }
  }

  /** Las que no están en `importadas`: las que se pueden guardar y las que tienen algún problema. */
  nuevas(importadas: ReadonlySet<string>): { validas: Respuesta[]; conProblemas: RespuestaConProblemas[] } {
    const validas: Respuesta[] = [];
    const conProblemas: RespuestaConProblemas[] = [];
    for (const { fila, numero, origen } of this.identificadas()) {
      if (origen !== null && importadas.has(origen)) continue;
      const { datos, problemas } = this.leer(fila);
      const recibida = this.celda(fila, MARCA_TEMPORAL);
      if (origen === null || !esFecha(recibida)) problemas.unshift('Marca temporal: falta la fecha y hora de la respuesta, que pone Google.');
      if (datos && origen !== null && esFecha(recibida) && problemas.length === 0) {
        // La planilla tiene la hora de Argentina, que es UTC-3 todo el año.
        validas.push({ origen, recibidaEn: new Date(Math.round(ORIGEN + recibida * DIA + 3 * 3_600_000)), datos });
      } else {
        const alumno = [this.celda(fila, DEL_ALUMNO.nombre), this.celda(fila, DEL_ALUMNO.apellido)].map(comoTexto).filter(Boolean).join(' ');
        conProblemas.push({ fila: numero, alumno: alumno || null, problemas });
      }
    }
    return { validas, conProblemas };
  }

  /** Todos los identificadores de la planilla, para buscar cuáles ya se importaron. */
  get origenes(): string[] {
    return this.identificadas().flatMap(({ origen }) => origen ?? []);
  }

  /** La marca temporal tiene milésimas. Si igual se repite, cuenta el orden, para que no se pierda ninguna respuesta. */
  private identificadas(): { fila: Fila; numero: number; origen: string | null }[] {
    const vistas = new Map<number, number>();
    return this.filas.flatMap((fila, i): { fila: Fila; numero: number; origen: string | null }[] => {
      if (i === 0 || fila.every((celda) => comoTexto(celda) === null)) return [];
      const marca = this.celda(fila, MARCA_TEMPORAL);
      if (!esFecha(marca)) return [{ fila, numero: i + 1, origen: null }];
      const vez = (vistas.get(marca) ?? 0) + 1;
      vistas.set(marca, vez);
      return [{ fila, numero: i + 1, origen: `${this.planillaId}:${marca}${vez > 1 ? `:${vez}` : ''}` }];
    });
  }

  private celda(fila: Fila, pregunta: Pregunta): Celda | undefined {
    const columna = this.columna(pregunta);
    return columna === -1 ? undefined : fila[columna];
  }

  private leer(fila: Fila): { datos: DatosDePreinscripcion | null; problemas: string[] } {
    const leerTodas = <P extends Record<string, Pregunta>>(preguntas: P): Record<keyof P, string | null> =>
      Object.fromEntries(Object.entries(preguntas).map(([dato, pregunta]) => [dato, comoTexto(this.celda(fila, pregunta))])) as Record<keyof P, string | null>;

    const tutores = TUTORES.map((preguntas) => ({ preguntas, datos: leerTodas(preguntas) })).filter(({ datos }, i) => i === 0 || Object.values(datos).some(Boolean));
    const resultado = esquemaDeDatosDePreinscripcion.safeParse(
      {
        alumno: { ...leerTodas(DEL_ALUMNO), fechaNacimiento: comoFecha(this.celda(fila, DEL_ALUMNO.fechaNacimiento)) },
        salud: leerTodas(DE_SALUD),
        tutores: tutores.map(({ datos }) => datos),
      },
      // Lo obligatorio que falta llega nulo.
      { error: ({ code, input }) => (code === 'invalid_type' && input === null ? 'Falta completar este dato.' : undefined) },
    );
    if (resultado.success) {
      const futura = resultado.data.alumno.fechaNacimiento > this.hoy;
      return { datos: resultado.data, problemas: futura ? [`${DEL_ALUMNO.fechaNacimiento.titulo}: no puede ser posterior a hoy.`] : [] };
    }

    const preguntaDe = ([parte, dato, delTutorDato]: PropertyKey[]): Pregunta | undefined => {
      if (parte === 'tutores') return (tutores[Number(dato)]?.preguntas as Record<string, Pregunta> | undefined)?.[String(delTutorDato)];
      return ({ ...DEL_ALUMNO, ...DE_SALUD } as Record<string, Pregunta>)[String(dato)];
    };
    const problemas = resultado.error.issues.map(({ path, message }) => {
      const pregunta = preguntaDe(path);
      return pregunta ? `${pregunta.titulo}: ${message.charAt(0).toLowerCase()}${message.slice(1)}` : message;
    });
    return { datos: null, problemas };
  }
}
