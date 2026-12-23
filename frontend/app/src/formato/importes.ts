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
