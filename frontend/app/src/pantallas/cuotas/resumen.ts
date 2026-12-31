import type { Esquemas } from '../../api/cliente.ts';
import { formatearPorcentaje } from '../../formato/numeros.ts';

/** (1, 'generó', 'cuota', 'generaron') → "generó 1 cuota"; con 5, "generaron 5 cuotas". */
export const contar = (cantidad: number, uno: string, cosa: string, varios: string): string =>
  `${cantidad === 1 ? uno : varios} ${cantidad} ${cosa}${cantidad === 1 ? '' : 's'}`;

/** Qué va a pasar si se abre el mes, en frases. */
export function anticipar({ resumen: { cuotas, conDescuento, conSaldoAFavor }, descuentoHermanos }: Pick<Esquemas['Mes'], 'resumen' | 'descuentoHermanos'>): string[] {
  if (cuotas === 0) return ['No hay alumnos activos: no se va a generar ninguna cuota.'];
  const frases = [`Se ${contar(cuotas, 'va a generar', 'cuota', 'van a generar')}, una por alumno activo.`];
  if (conDescuento > 0) frases.push(`${conDescuento} con el ${formatearPorcentaje(descuentoHermanos)} % de descuento por hermanos.`);
  if (conSaldoAFavor > 0) frases.push(`${contar(conSaldoAFavor, 'Hay', 'alumno', 'Hay')} con saldo a favor: se descuenta de lo que deban, primero de lo más viejo.`);
  return frases;
}
