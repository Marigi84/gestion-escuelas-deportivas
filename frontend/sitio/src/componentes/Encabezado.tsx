import { useEffect, useState } from 'react';
import type { Contenido } from '../contenido/tipos';
import { Foto } from './Foto';
import { IconoCerrar, IconoMenu } from './Iconos';

export interface Enlace {
  id: string;
  texto: string;
}

interface Props {
  c: Contenido;
  enlaces: Enlace[];
  inscripcion?: string;
}

/** Menú transparente sobre la portada; al bajar toma el color de la escuela (identidad-visual.md). */
export function Encabezado({ c, enlaces, inscripcion }: Props) {
  const [solido, setSolido] = useState(false);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    const revisar = () => setSolido(window.scrollY > 40);
    revisar();
    window.addEventListener('scroll', revisar, { passive: true });
    return () => window.removeEventListener('scroll', revisar);
  }, []);

  useEffect(() => {
    if (!abierto) return;
    const cerrarConEsc = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    window.addEventListener('keydown', cerrarConEsc);
    return () => window.removeEventListener('keydown', cerrarConEsc);
  }, [abierto]);

  return (
    <header className={`encabezado${solido || abierto ? ' encabezado--solido' : ''}`}>
      <div className="contenedor encabezado__fila">
        <a href="#inicio" className="marca" onClick={() => setAbierto(false)}>
          <Foto foto={c.tema.escudo} alt="" sizes="48px" className="marca__escudo" prioridad />
          <span className="marca__nombre">{c.escuela.nombre}</span>
        </a>
        <nav id="menu" className={`menu${abierto ? ' menu--abierto' : ''}`} aria-label="Secciones">
          <ul>
            {enlaces.map((e) => (
              <li key={e.id}>
                <a href={`#${e.id}`} onClick={() => setAbierto(false)}>
                  {e.texto}
                </a>
              </li>
            ))}
          </ul>
          {inscripcion && (
            <a className="boton boton--principal menu__inscribite" href={inscripcion} target="_blank" rel="noopener">
              Inscribite
            </a>
          )}
        </nav>
        <button
          type="button"
          className="menu__boton"
          aria-expanded={abierto}
          aria-controls="menu"
          aria-label={abierto ? 'Cerrar el menú' : 'Abrir el menú'}
          onClick={() => setAbierto(!abierto)}
        >
          {abierto ? <IconoCerrar /> : <IconoMenu />}
        </button>
      </div>
    </header>
  );
}
