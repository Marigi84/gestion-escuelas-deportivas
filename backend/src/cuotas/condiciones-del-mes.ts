import { ReglaDeNegocioError } from '../comun/errores.js';
import type { Apertura, Mes } from './cuotas.esquemas.js';

/** Las reglas de cobro de la escuela, que se proponen al abrir cada mes. */
export interface ReglasSugeridas {
  diaVencimiento: number;
  /** En orden de escalón. Sin día: al vencer. */
  recargos: { porcentaje: number; dia: number | null }[];
}

export interface EscalonDelMes {
  porcentaje: number;
  fechaAplicacion: string;
}

const aTexto = (fecha: Date): string => fecha.toISOString().slice(0, 10);

/** "2027-02" → 28 de febrero. Con `siguientes`, el último día de un mes posterior. */
function ultimoDia(periodo: string, siguientes = 0): string {
  const [anio = 0, mes = 0] = periodo.split('-').map(Number);
  return aTexto(new Date(Date.UTC(anio, mes + siguientes, 0)));
}

/** El día de ese mes o, si no lo tiene, el último (RN-05). */
function diaDelMes(periodo: string, dia: number): string {
  const ultimo = ultimoDia(periodo);
  const fecha = `${periodo}-${String(dia).padStart(2, '0')}`;
  return fecha < ultimo ? fecha : ultimo;
}

export function diaSiguiente(fecha: string): string {
  const siguiente = new Date(fecha);
  siguiente.setUTCDate(siguiente.getUTCDate() + 1);
  return aTexto(siguiente);
}

/**
 * El vencimiento y los recargos que se proponen (RN-05, RN-09). Si el mes se abre cuando el día sugerido ya pasó, se
 * propone el último día del mes. Un recargo de día fijo que quedaría antes del vencimiento pasa a ser "al vencer", y
 * el segundo no se propone si no queda después del primero.
 */
export function proponerCondiciones(periodo: string, { diaVencimiento, recargos }: ReglasSugeridas, hoy: string): Pick<Mes, 'recargos'> & { fechaVencimiento: string } {
  const sugerido = diaDelMes(periodo, diaVencimiento);
  const fechaVencimiento = hoy.startsWith(periodo) && sugerido < hoy ? ultimoDia(periodo) : sugerido;
  const propuestos: Mes['recargos'] = [];
  for (const { porcentaje, dia } of recargos) {
    const anterior = propuestos.at(-1);
    const fija = dia === null ? null : diaDelMes(periodo, dia);
    if (!anterior) {
      const alVencer = fija === null || fija <= fechaVencimiento;
      propuestos.push({ porcentaje, alVencer, fechaAplicacion: alVencer ? diaSiguiente(fechaVencimiento) : fija });
    } else if (fija !== null && fija > anterior.fechaAplicacion) {
      propuestos.push({ porcentaje, alVencer: false, fechaAplicacion: fija });
    }
  }
  return { fechaVencimiento, recargos: propuestos };
}

/** Controla lo que confirmó el administrador y devuelve los escalones con su fecha (RN-05, RN-09). */
export function controlarCondiciones(periodo: string, { fechaVencimiento, recargos }: Pick<Apertura, 'fechaVencimiento' | 'recargos'>, hoy: string): EscalonDelMes[] {
  if (fechaVencimiento < hoy) throw new ReglaDeNegocioError('RN-05', 'El vencimiento no puede ser anterior a hoy: las cuotas nacerían vencidas.');
  const limite = ultimoDia(periodo, 1);
  if (fechaVencimiento > limite) throw new ReglaDeNegocioError('RN-05', 'El vencimiento puede ser hasta el último día del mes siguiente.');

  const escalones: EscalonDelMes[] = [];
  for (const { porcentaje, fechaAplicacion } of recargos) {
    const anterior = escalones.at(-1);
    if (anterior && fechaAplicacion === null) throw new ReglaDeNegocioError('RN-09', 'El segundo recargo necesita una fecha.');
    const fecha = fechaAplicacion ?? diaSiguiente(fechaVencimiento);
    if (fecha <= (anterior?.fechaAplicacion ?? fechaVencimiento)) {
      throw new ReglaDeNegocioError('RN-09', anterior ? 'El segundo recargo tiene que aplicarse después del primero.' : 'El recargo tiene que aplicarse después del vencimiento.');
    }
    // Al vencer siempre vale, aunque el vencimiento sea el último día permitido.
    if (fechaAplicacion !== null && fecha > limite) throw new ReglaDeNegocioError('RN-09', 'Los recargos pueden aplicarse hasta el último día del mes siguiente.');
    escalones.push({ porcentaje, fechaAplicacion: fecha });
  }
  return escalones;
}
