/** Fechas y horas en la zona de Argentina, que es la de las escuelas (RNF-26). */

const ZONA = 'America/Argentina/Buenos_Aires';

function partes(fecha: Date, opciones: Intl.DateTimeFormatOptions): Record<string, string> {
  const formato = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA, hourCycle: 'h23', ...opciones });
  return Object.fromEntries(formato.formatToParts(fecha).map((p) => [p.type, p.value]));
}

/** Hoy en Argentina como AAAA-MM-DD, aunque el dispositivo esté en otra zona. */
export function hoyEnArgentina(ahora: Date = new Date()): string {
  const p = partes(ahora, { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${p.year}-${p.month}-${p.day}`;
}

/** "2026-12-19T00:30:00Z" → "18/12/2026 21:30" */
export function formatearFechaHora(iso: string): string {
  const p = partes(new Date(iso), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

/** "2026-12-18" → "18/12/2026" */
export function formatearFecha(aaaammdd: string): string {
  const [a, m, d] = aaaammdd.split('-');
  return `${d}/${m}/${a}`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2027-04" → "abril de 2027" */
export function nombreDelMes(periodo: string): string {
  const [anio, mes] = periodo.split('-');
  return `${MESES[Number(mes) - 1]} de ${anio}`;
}

/** Para un título: "Abril de 2027" */
export const conMayuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);
