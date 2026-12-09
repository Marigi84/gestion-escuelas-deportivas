import type { Contenido } from '../contenido/tipos';
import { Foto } from './Foto';
import { IconoFacebook, IconoInstagram, IconoMail, IconoTiktok, IconoUbicacion, IconoWhatsapp, IconoX, IconoYoutube } from './Iconos';

const REDES = {
  instagram: { nombre: 'Instagram', Icono: IconoInstagram },
  facebook: { nombre: 'Facebook', Icono: IconoFacebook },
  tiktok: { nombre: 'TikTok', Icono: IconoTiktok },
  youtube: { nombre: 'YouTube', Icono: IconoYoutube },
  x: { nombre: 'X', Icono: IconoX },
} as const;

/** 9. Pie (RFP-07): siempre está, porque lleva el contacto. */
export function Pie({ c, whatsapp }: { c: Contenido; whatsapp?: string }) {
  const redes = Object.entries(c.contacto.redes ?? {}).filter(([, url]) => url) as [keyof typeof REDES, string][];
  const telefono = c.contacto.whatsapp?.replace(/^549?(\d{3})(\d{3})(\d+)$/, '$1 $2-$3');
  const anio = new Date().getFullYear();
  return (
    <footer id="contacto" className="pie">
      <div className="contenedor pie__fila">
        <div className="marca marca--pie">
          <Foto foto={c.tema.escudo} alt="" sizes="48px" className="marca__escudo" />
          <span className="marca__nombre">{c.escuela.nombre}</span>
        </div>
        <ul className="pie__contacto">
          {whatsapp && (
            <li><a href={whatsapp} target="_blank" rel="noopener"><IconoWhatsapp /> {telefono}</a></li>
          )}
          {c.contacto.email && (
            <li><a href={`mailto:${c.contacto.email}`}><IconoMail /> {c.contacto.email}</a></li>
          )}
          {c.ubicacion?.direccion && (
            <li><span><IconoUbicacion /> {[c.ubicacion.direccion, c.ubicacion.ciudad].filter(Boolean).join(', ')}</span></li>
          )}
        </ul>
        {redes.length > 0 && (
          <ul className="pie__redes" aria-label="Redes sociales">
            {redes.map(([red, url]) => {
              const { nombre, Icono } = REDES[red];
              return (
                <li key={red}>
                  <a href={url} target="_blank" rel="noopener" aria-label={`${nombre} de ${c.escuela.nombreCorto ?? c.escuela.nombre}`}>
                    <Icono />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="contenedor pie__legal">
        <span>© {anio} {c.escuela.nombre}</span>
        <a href="https://sportgestor.com.ar" target="_blank" rel="noopener">Hecho con SportGestor</a>
      </div>
    </footer>
  );
}
