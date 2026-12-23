import type { CSSProperties } from 'react';

/** Colores de la base que hacen falta para calcular los de la escuela. Coinciden con base.css. */
export const TEXTO = '#14181F';
export const BLANCO = '#FFFFFF';
const NEGRO = '#000000';
/** Fondo gris de las pantallas: el peor caso para un texto de color. */
export const FONDO = '#ECEEF2';
/** Opción activa del menú: el peor caso para un detalle de color sobre el menú oscuro. */
export const MENU_ACTIVO = '#2B323D';

/** Color de SportGestor: el de las zonas sin escuela y el de una escuela que todavía no eligió el suyo. */
export const COLOR_SPORTGESTOR = '#22B8CF';

type Rgb = [number, number, number];

export function esColorValido(color: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(color);
}

function aRgb(color: string): Rgb {
  return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as Rgb;
}

function aHex(rgb: Rgb): string {
  return `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function luminancia(color: string): number {
  const [r, g, b] = aRgb(color).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relación de contraste WCAG entre dos colores, de 1 a 21. */
export function contraste(a: string, b: string): number {
  const [mayor, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (mayor + 0.05) / (menor + 0.05);
}

/** Acerca `color` a `destino` de a poco, hasta que llega al contraste `minimo` sobre `fondo`. */
function acercarHasta(color: string, destino: string, fondo: string, minimo: number): string {
  const desde = aRgb(color);
  const hasta = aRgb(destino);
  for (let paso = 0; paso <= 50; paso++) {
    const prueba = aHex(desde.map((v, i) => v + ((hasta[i] - v) * paso) / 50) as Rgb);
    if (contraste(prueba, fondo) >= minimo) return prueba;
  }
  return destino;
}

/**
 * Blanco o el negro de los textos, el de más contraste. En algunos tonos medios ninguno de los dos llega a
 * 4,5 a 1: ahí se usa el negro puro o el blanco, y uno de los dos siempre llega.
 */
function textoSobre(fondo: string): string {
  const mejor = contraste(fondo, BLANCO) >= contraste(fondo, TEXTO) ? BLANCO : TEXTO;
  return contraste(fondo, mejor) >= 4.5 ? mejor : NEGRO;
}

export interface Tema {
  /** El color de la escuela, tal como lo eligió. */
  principal: string;
  /** Texto sobre el color de la escuela: blanco o negro, el de más contraste. */
  sobrePrincipal: string;
  /** El mismo color, más oscuro si hace falta: enlaces y bordes sobre fondo claro (4,5 a 1). */
  acento: string;
  /** El mismo color, más claro si hace falta: detalles sobre el menú oscuro (3 a 1). */
  acentoEnMenu: string;
}

/** Deriva del color de la escuela los que usa la interfaz. Nunca rechaza un color: lo ajusta. */
export function crearTema(color: string | null | undefined): Tema {
  const principal = color && esColorValido(color) ? color.toUpperCase() : COLOR_SPORTGESTOR;
  return {
    principal,
    sobrePrincipal: textoSobre(principal),
    acento: acercarHasta(principal, TEXTO, FONDO, 4.5),
    acentoEnMenu: acercarHasta(principal, BLANCO, MENU_ACTIVO, 3),
  };
}

/** El tema como variables de CSS, para el contenedor de la pantalla. */
export function variablesDelTema(tema: Tema): CSSProperties {
  return {
    '--principal': tema.principal,
    '--sobre-principal': tema.sobrePrincipal,
    '--acento': tema.acento,
    '--acento-en-menu': tema.acentoEnMenu,
  } as CSSProperties;
}
