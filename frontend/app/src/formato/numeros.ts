/** "12,5" o "12.5" → 12.5. Devuelve `null` si no es un número con hasta dos decimales. */
export function leerPorcentaje(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.');
  return /^\d{1,3}(\.\d{1,2})?$/.test(limpio) ? Number(limpio) : null;
}

/** 12.5 → "12,5" */
export const formatearPorcentaje = (valor: number): string => String(valor).replace('.', ',');

/** Un día del mes, o `null` si no lo es. */
export function leerDia(texto: string): number | null {
  const dia = /^\d{1,2}$/.test(texto.trim()) ? Number(texto) : 0;
  return dia >= 1 && dia <= 31 ? dia : null;
}
