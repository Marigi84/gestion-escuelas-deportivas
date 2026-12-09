import type { Foto as TFoto } from '../contenido/tipos';

interface Props {
  foto: TFoto;
  alt: string;
  /** Ancho con el que se muestra, para que el navegador elija el tamaño justo. */
  sizes: string;
  className?: string;
  prioridad?: boolean;
}

/** Foto en AVIF y WebP, en varios tamaños, que carga recién cuando se llega a ella. */
export function Foto({ foto, alt, sizes, className, prioridad = false }: Props) {
  return (
    <picture>
      <source type="image/avif" srcSet={foto.avif} sizes={sizes} />
      <source type="image/webp" srcSet={foto.webp} sizes={sizes} />
      <img
        src={foto.src}
        alt={alt}
        width={foto.ancho}
        height={foto.alto}
        className={className}
        loading={prioridad ? 'eager' : 'lazy'}
        decoding={prioridad ? 'sync' : 'async'}
        fetchPriority={prioridad ? 'high' : 'auto'}
      />
    </picture>
  );
}
