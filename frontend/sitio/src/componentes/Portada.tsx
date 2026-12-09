import type { ClaveSeccion, Contenido } from '../contenido/tipos';
import { Foto } from './Foto';
import { IconoCalendario, IconoImagen, IconoTrofeo, IconoUbicacion, IconoWhatsapp } from './Iconos';

const ACCESOS: { clave: ClaveSeccion; id: string; titulo: string; bajada: string; Icono: typeof IconoCalendario }[] = [
  { clave: 'categorias', id: 'categorias', titulo: 'Categorías y horarios', bajada: 'Por edad', Icono: IconoCalendario },
  { clave: 'actividades', id: 'actividades', titulo: 'Actividades', bajada: 'Torneos y viajes', Icono: IconoTrofeo },
  { clave: 'galeria', id: 'galeria', titulo: 'Galería', bajada: 'Fotos', Icono: IconoImagen },
  { clave: 'ubicacion', id: 'ubicacion', titulo: 'Ubicación', bajada: 'Cómo llegar', Icono: IconoUbicacion },
];

interface Props {
  c: Contenido;
  visibles: ClaveSeccion[];
  inscripcion?: string;
  whatsapp?: string;
}

export function Portada({ c, visibles, inscripcion, whatsapp }: Props) {
  const accesos = ACCESOS.filter((a) => visibles.includes(a.clave));
  const { titulo, etiqueta, bajada } = c.portada;
  return (
    <section id="inicio" className="portada" aria-labelledby="titulo-portada">
      <div className="portada__cabecera">
      <div className="portada__foto">
        <Foto foto={c.tema.fotoPortada} alt="" sizes="100vw" prioridad />
      </div>
      <div className="contenedor portada__texto">
        {etiqueta && <p className="etiqueta etiqueta--clara">{etiqueta}</p>}
        <h1 id="titulo-portada" className="portada__titulo">
          {titulo.linea1}
          {titulo.linea2 && (
            <>
              {' '}
              <span className="portada__linea2">{titulo.linea2}</span>
            </>
          )}
        </h1>
        {bajada && <p className="portada__bajada">{bajada}</p>}
        <div className="portada__botones">
          {inscripcion && (
            <a className="boton boton--principal boton--grande" href={inscripcion} target="_blank" rel="noopener">
              Inscribite
            </a>
          )}
          {whatsapp && (
            <a className="boton boton--contorno boton--grande" href={whatsapp} target="_blank" rel="noopener">
              <IconoWhatsapp /> Consultar por WhatsApp
            </a>
          )}
        </div>
      </div>
      </div>
      {accesos.length > 0 && (
        <nav className="contenedor accesos" aria-label="Accesos rápidos">
          <ul style={{ ['--columnas' as string]: accesos.length }}>
            {accesos.map(({ id, titulo: t, bajada: b, Icono }) => (
              <li key={id}>
                <a href={`#${id}`}>
                  <span className="icono-caja"><Icono /></span>
                  <span>
                    <strong>{t}</strong>
                    <small>{b}</small>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </section>
  );
}
