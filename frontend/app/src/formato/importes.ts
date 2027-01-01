/**
 * Importes en pesos. Siempre se trabaja con texto decimal ("12500.50") y con enteros en centavos:
 * nunca con números de punto flotante.
 */

const FORMATO_IMPORTE = /^\d+(\.\d{1,2})?$/;

/** Pasa "12500.5" a 1250050 centavos. Devuelve `null` si el texto no es un importe válido. */
export function aCentavos(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.');
  if (!FORMATO_IMPORTE.test(limpio)) return null;
  const [enteros, decimales = ''] = limpio.split('.');
  return Number(enteros) * 100 + Number(decimales.padEnd(2, '0'));
}

/** Lo que se escribe como importe, con o sin puntos de miles: "30.000,50" → "30000.50". `null` si no es un importe mayor que cero. */
export function leerImporte(texto: string): string | null {
  const importe = leerImporteOCero(texto);
  return importe === '0.00' ? null : importe;
}

/** Como `leerImporte`, pero también acepta el cero. */
export function leerImporteOCero(texto: string): string | null {
  const limpio = texto.trim();
  const centavos = aCentavos(/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(limpio) ? limpio.replace(/\./g, '') : limpio);
  return centavos === null ? null : deCentavos(centavos);
}

/** Un importe para corregirlo en un campo: "30000.00" → "30000", "30000.50" → "30000,50". */
export const importeParaEditar = (importe: string): string => importe.replace(/\.00$/, '').replace('.', ',');

/** Pasa 1250050 centavos a "12500.50". */
export function deCentavos(centavos: number): string {
  const entero = Math.trunc(centavos / 100);
  const resto = String(Math.abs(centavos % 100)).padStart(2, '0');
  return `${entero}.${resto}`;
}

/** Suma textos decimales sin errores de redondeo. Los textos inválidos cuentan como cero. */
export function sumar(importes: string[]): string {
  return deCentavos(importes.reduce((total, texto) => total + (aCentavos(texto) ?? 0), 0));
}

/** "12500.5" → "$ 12.500,50"; "-500.00" → "-$ 500,00" */
export function formatearPesos(texto: string): string {
  const negativo = texto.trim().startsWith('-');
  const centavos = aCentavos(texto.trim().replace(/^-/, '')) ?? 0;
  const [enteros, decimales] = deCentavos(centavos).split('.');
  return `${negativo && centavos > 0 ? '-' : ''}$ ${enteros.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimales}`;
}
