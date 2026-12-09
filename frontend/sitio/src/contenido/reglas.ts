// Reglas de la plantilla que no dependen de React: qué secciones se muestran,
// colores según contraste y enlaces de contacto. Se prueban en reglas.test.ts.
import type { ClaveSeccion, ContenidoArchivo } from './tipos';

/** Orden fijo de las secciones ocultables (wireframes.md). */
export const ORDEN_SECCIONES: ClaveSeccion[] = [
  'sobreLaEscuela',
  'categorias',
  'actividades',
  'galeria',
  'novedades',
  'inscripcion',
  'ubicacion',
];

const lleno = (v: unknown): boolean =>
  v !== undefined && v !== null && !(typeof v === 'string' && v.trim() === '') && !(Array.isArray(v) && v.length === 0);

/** Una sección tiene contenido si tiene al menos un dato para mostrar. */
export function tieneContenido<F>(c: ContenidoArchivo<F>, clave: ClaveSeccion): boolean {
  switch (clave) {
    case 'sobreLaEscuela': {
      const s = c.sobreLaEscuela;
      return !!s && [s.historia, s.mision, s.propuesta, s.valores, s.fotos, s.equipo].some(lleno);
    }
    case 'categorias':
      return lleno(c.categorias?.lista);
    case 'actividades':
      return lleno(c.actividades?.lista);
    case 'galeria':
      return lleno(c.galeria?.fotos);
    case 'novedades':
      return lleno(c.novedades);
    case 'inscripcion':
      // Siempre hay un camino para inscribirse: el formulario o WhatsApp.
      return lleno(c.inscripcion?.formulario) || lleno(c.contacto.whatsapp);
    case 'ubicacion':
      return lleno(c.ubicacion?.direccion);
  }
}

/** Secciones que se muestran: no ocultas por la escuela y con contenido (#45). */
export function seccionesVisibles<F>(c: ContenidoArchivo<F>): ClaveSeccion[] {
  return ORDEN_SECCIONES.filter((k) => c.secciones?.[k] !== false && tieneContenido(c, k));
}

// ---- Colores --------------------------------------------------------------

export const TEXTO = '#14181F';
export const BLANCO = '#FFFFFF';
/** Tono más claro del velo de la portada: el peor caso para el contraste. */
const VELO_PORTADA = '#2A3140';

function luminancia(hex: string): number {
  const h = hex.replace('#', '');
  const completo = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(completo.slice(i, i + 2), 16) / 255);
  const lineal = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lineal(r) + 0.7152 * lineal(g) + 0.0722 * lineal(b);
}

/** Relación de contraste WCAG entre dos colores. */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export function esColorValido(color: string): boolean {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color);
}

/** Fondo gris de las secciones alternas: el peor caso para el texto de color. */
const FONDO_GRIS = '#F5F6F8';

/** Oscurece el color de a poco hasta que llegue al contraste pedido sobre el fondo. */
export function oscurecerHasta(color: string, fondo: string, minimo: number): string {
  const h = color.replace('#', '');
  const completo = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
  const rgb = [0, 2, 4].map((i) => parseInt(completo.slice(i, i + 2), 16));
  for (let f = 1; f >= 0; f -= 0.02) {
    const prueba = '#' + rgb.map((v) => Math.round(v * f).toString(16).padStart(2, '0')).join('').toUpperCase();
    if (contraste(prueba, fondo) >= minimo) return prueba;
  }
  return TEXTO;
}

/** Colores derivados del color de la escuela (guía de estilo, identidad-visual.md). */
export function coloresDelTema(principal: string) {
  return {
    principal,
    // Texto sobre el color de la escuela: blanco o negro, el de más contraste.
    sobrePrincipal: contraste(principal, BLANCO) >= contraste(principal, TEXTO) ? BLANCO : TEXTO,
    // Segunda línea del título sobre la foto oscura: el color si llega a 3 a 1.
    acentoSobreFoto: contraste(principal, VELO_PORTADA) >= 3 ? principal : BLANCO,
    // Íconos y detalles sobre blanco: el color si llega a 3 a 1.
    acentoSobreBlanco: contraste(principal, BLANCO) >= 3 ? principal : TEXTO,
    // Texto de color (etiquetas y enlaces) sobre blanco o gris: necesita 4,5 a 1,
    // así que si no llega se usa el mismo color más oscuro.
    textoAcento: contraste(principal, FONDO_GRIS) >= 4.5 ? principal : oscurecerHasta(principal, FONDO_GRIS, 4.5),
  };
}

// ---- Contacto -------------------------------------------------------------

export function enlaceWhatsapp(numero: string, mensaje?: string): string {
  const limpio = numero.replace(/\D/g, '');
  return `https://wa.me/${limpio}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ''}`;
}

export function mensajeWhatsapp<F>(c: ContenidoArchivo<F>): string {
  return c.contacto.mensajeWhatsapp ?? `Hola, quería hacer una consulta sobre ${c.escuela.nombreCorto ?? c.escuela.nombre}.`;
}

/**
 * A dónde lleva "Inscribite": al formulario de preinscripción si la escuela lo cargó;
 * si no, a WhatsApp con un mensaje de inscripción.
 */
export function enlaceInscripcion<F>(c: ContenidoArchivo<F>): string | undefined {
  if (lleno(c.inscripcion?.formulario)) return c.inscripcion!.formulario;
  if (lleno(c.contacto.whatsapp)) {
    const nombre = c.escuela.nombreCorto ?? c.escuela.nombre;
    return enlaceWhatsapp(c.contacto.whatsapp!, `Hola, quiero inscribir a mi hijo/a en ${nombre}.`);
  }
  return undefined;
}

/** Dirección pública del sitio: dominio propio o subdominio de la plataforma. */
export function urlDelSitio<F>(c: ContenidoArchivo<F>): string {
  const dominio = c.escuela.dominio ?? `${c.escuela.codigo}.sportgestor.com.ar`;
  return `https://${dominio}/`;
}
