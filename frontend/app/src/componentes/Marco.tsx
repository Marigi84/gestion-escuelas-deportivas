import type { ReactNode } from 'react';
import { crearTema, variablesDelTema } from '../estilos/tema.ts';

interface PropsMarco {
  /** Color principal de la escuela. Sin color, el de SportGestor. */
  color?: string | null;
  /** Nombre de la escuela o de la zona. */
  titulo: string;
  subtitulo?: string;
  /** Escudo de la escuela. Sin escudo se muestran sus iniciales. */
  escudo?: string;
  menu?: ReactNode;
  barra?: ReactNode;
  children: ReactNode;
}

function iniciales(nombre: string): string {
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

/** Estructura de las pantallas con sesión: menú oscuro, barra superior y contenido, con el color de la escuela. */
export function Marco({ color, titulo, subtitulo, escudo, menu, barra, children }: PropsMarco) {
  return (
    <div className="marco" style={variablesDelTema(crearTema(color))}>
      <a className="saltar" href="#contenido">Ir al contenido</a>
      <div className="marco__lateral">
        <div className="marco__identidad">
          {escudo ? <img className="escudo" src={escudo} alt="" /> : <span className="escudo escudo--iniciales" aria-hidden="true">{iniciales(titulo)}</span>}
          <span>
            <strong className="marco__titulo">{titulo}</strong>
            {subtitulo && <span className="marco__subtitulo">{subtitulo}</span>}
          </span>
        </div>
        {menu}
        <p className="marco__marca">SportGestor</p>
      </div>
      <div className="marco__cuerpo">
        {barra && <header className="marco__barra">{barra}</header>}
        <main id="contenido" className="marco__contenido" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
