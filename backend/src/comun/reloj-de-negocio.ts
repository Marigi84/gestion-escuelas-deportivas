/** Zona horaria de las fechas del negocio (RNF-24). */
export const ZONA_DEL_NEGOCIO = 'America/Argentina/Buenos_Aires';

const formatoDeFecha = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_DEL_NEGOCIO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * El servidor trabaja en UTC. Las fechas del negocio (vencimientos, recargos, el mes de una cuota)
 * se calculan con la hora de Argentina, siempre a través de este reloj y nunca con `new Date()`
 * suelto. En las pruebas se le pasa un reloj fijo.
 */
export class RelojDeNegocio {
  constructor(private readonly reloj: () => Date = () => new Date()) {}

  /** El momento exacto, para guardar en columnas `timestamptz`. */
  ahora(): Date {
    return this.reloj();
  }

  /** La fecha de hoy en Argentina, en formato AAAA-MM-DD. */
  hoy(): string {
    return formatoDeFecha.format(this.reloj());
  }
}
