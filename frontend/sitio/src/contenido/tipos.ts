// Tipos del archivo de contenido de cada escuela (escuelas/<codigo>/contenido.yaml).
// La estructura está documentada en docs/06-sitio-publico/plantilla.md.

/** Foto ya optimizada por el plugin de la escuela: varios anchos en AVIF y WebP. */
export interface Foto {
  src: string;
  avif: string;
  webp: string;
  ancho: number;
  alto: number;
}

export type ClaveSeccion =
  | 'sobreLaEscuela'
  | 'categorias'
  | 'actividades'
  | 'galeria'
  | 'novedades'
  | 'inscripcion'
  | 'ubicacion';

export interface Categoria {
  nombre: string;
  edades?: string;
  dias?: string;
  horario?: string;
  lugar?: string;
}

export interface Actividad<F = string> {
  titulo: string;
  fecha?: string;
  lugar?: string;
  descripcion?: string;
  requisitos?: string[];
  fotos?: F[];
}

export interface Novedad {
  fecha: string;
  titulo: string;
  resumen?: string;
  destacado?: boolean;
  lugar?: string;
}

export interface MiembroEquipo<F = string> {
  nombre: string;
  rol?: string;
  foto?: F;
}

/** Contenido tal como se escribe en el YAML (las fotos son rutas). */
export interface ContenidoArchivo<F = string> {
  escuela: { nombre: string; nombreCorto?: string; codigo: string; dominio?: string };
  tema: { escudo: F; colorPrincipal: string; fotoPortada: F };
  secciones?: Partial<Record<ClaveSeccion, boolean>>;
  portada: { etiqueta?: string; titulo: { linea1: string; linea2?: string }; bajada?: string };
  sobreLaEscuela?: {
    titulo?: string;
    fundacion?: number | string;
    historia?: string;
    mision?: string;
    propuesta?: string;
    valores?: string[];
    fotos?: F[];
    equipo?: MiembroEquipo<F>[];
  };
  categorias?: { intro?: string; lista?: Categoria[] };
  actividades?: { intro?: string; lista?: Actividad<F>[] };
  galeria?: { intro?: string; fotos?: F[] };
  novedades?: Novedad[];
  inscripcion?: { texto?: string; requisitos?: string[]; nota?: string; formulario?: string };
  ubicacion?: { direccion?: string; ciudad?: string; mapa?: string };
  contacto: {
    whatsapp?: string;
    mensajeWhatsapp?: string;
    email?: string;
    redes?: Partial<Record<'instagram' | 'facebook' | 'tiktok' | 'youtube' | 'x', string>>;
  };
  seo?: { descripcion?: string };
}

/** Contenido con las fotos ya procesadas, listo para la plantilla. */
export type Contenido = ContenidoArchivo<Foto> & {
  /** Dirección pública del sitio, con barra final. */
  url: string;
  /** Imagen para compartir (1200 × 630). */
  imagenCompartir: string;
  favicon: string;
};
