import { Fragment, type CSSProperties, type ReactNode } from 'react';
import type { ClaveSeccion, Contenido } from './contenido/tipos';
import { coloresDelTema, enlaceInscripcion, enlaceWhatsapp, mensajeWhatsapp, seccionesVisibles } from './contenido/reglas';
import { Encabezado, type Enlace } from './componentes/Encabezado';
import { Portada } from './componentes/Portada';
import { Actividades, Categorias, Galeria, Inscripcion, Novedades, SobreLaEscuela, Ubicacion } from './componentes/Secciones';
import { Pie } from './componentes/Pie';
import { IconoWhatsapp } from './componentes/Iconos';

const MENU: Partial<Record<ClaveSeccion, Enlace>> = {
  sobreLaEscuela: { id: 'nosotros', texto: 'Nosotros' },
  categorias: { id: 'categorias', texto: 'Categorías' },
  actividades: { id: 'actividades', texto: 'Actividades' },
  galeria: { id: 'galeria', texto: 'Galería' },
  novedades: { id: 'novedades', texto: 'Novedades' },
  ubicacion: { id: 'ubicacion', texto: 'Ubicación' },
};

/** Sitio de una escuela en una sola página. Todo sale del archivo de contenido (RNF-33). */
export function App({ c }: { c: Contenido }) {
  const visibles = seccionesVisibles(c);
  const tema = coloresDelTema(c.tema.colorPrincipal);
  const whatsapp = c.contacto.whatsapp ? enlaceWhatsapp(c.contacto.whatsapp, mensajeWhatsapp(c)) : undefined;
  const inscripcion = enlaceInscripcion(c);
  const enlaces = [...visibles.flatMap((k) => (MENU[k] ? [MENU[k]] : [])), { id: 'contacto', texto: 'Contacto' }];
  const estilo = {
    '--principal': tema.principal,
    '--sobre-principal': tema.sobrePrincipal,
    '--acento-foto': tema.acentoSobreFoto,
    '--acento': tema.acentoSobreBlanco,
    '--acento-texto': tema.textoAcento,
  } as CSSProperties;

  const secciones: Record<ClaveSeccion, () => ReactNode> = {
    sobreLaEscuela: () => <SobreLaEscuela c={c} />,
    categorias: () => <Categorias c={c} />,
    actividades: () => <Actividades c={c} />,
    galeria: () => <Galeria c={c} />,
    novedades: () => <Novedades c={c} />,
    inscripcion: () => <Inscripcion c={c} enlace={inscripcion!} whatsapp={whatsapp} />,
    ubicacion: () => <Ubicacion c={c} />,
  };

  return (
    <div className="sitio" style={estilo}>
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      <Encabezado c={c} enlaces={enlaces} inscripcion={inscripcion} />
      <main id="contenido">
        <Portada c={c} visibles={visibles} inscripcion={inscripcion} whatsapp={whatsapp} />
        {visibles.map((k) => (
          <Fragment key={k}>{secciones[k]()}</Fragment>
        ))}
      </main>
      <Pie c={c} whatsapp={whatsapp} />
      {whatsapp && (
        <a className="whatsapp-flotante" href={whatsapp} target="_blank" rel="noopener" aria-label="Consultar por WhatsApp">
          <IconoWhatsapp />
        </a>
      )}
    </div>
  );
}
