import { IconMenu2, IconX } from '@tabler/icons-react';
import { useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { crearTema, variablesDelTema } from '../estilos/tema.ts';
import { Escudo } from './Escudo.tsx';

interface PropsMarco {
  /** Color principal de la escuela. Sin color, el de SportGestor. */
  color?: string | null;
  /** Nombre de la escuela o de la zona. */
  titulo: string;
  subtitulo?: string;
  /** Escudo de la escuela. Sin escudo se muestran sus iniciales. */
  escudo?: string | null;
  menu: ReactNode;
  /** Siempre visible en la barra superior: por ejemplo, el estado de la conexión. */
  barra?: ReactNode;
  /** El usuario y el cierre de sesión. En el celular aparece al abrir el menú. */
  usuario?: ReactNode;
  children: ReactNode;
}

/**
 * Estructura de las pantallas con sesión: menú oscuro, barra superior y contenido, con el color de la escuela.
 * En el celular el menú se abre con un botón y se cierra al elegir una opción, con el mismo botón o con Escape.
 */
export function Marco({ color, titulo, subtitulo, escudo, menu, barra, usuario, children }: PropsMarco) {
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const contenido = useRef<HTMLElement>(null);
  const idMenu = useId();

  /** Al elegir una opción, o al cerrar la sesión, el menú se cierra para que se vea el resultado. */
  function alElegir(evento: MouseEvent, control: string) {
    if (!abierto || !(evento.target as Element).closest(control)) return;
    setAbierto(false);
    contenido.current?.focus();
  }
  function alApretarTecla(evento: KeyboardEvent) {
    if (evento.key !== 'Escape' || !abierto) return;
    setAbierto(false);
    boton.current?.focus();
  }

  return (
    <div className={abierto ? 'marco marco--abierto' : 'marco'} style={variablesDelTema(crearTema(color))}>
      <a className="saltar" href="#contenido">Ir al contenido</a>
      <div className="marco__lateral" onKeyDown={alApretarTecla}>
        <div className="marco__identidad">
          <button ref={boton} type="button" className="marco__abrir" aria-expanded={abierto} aria-controls={idMenu} onClick={() => setAbierto(!abierto)}>
            {abierto ? <IconX aria-hidden="true" /> : <IconMenu2 aria-hidden="true" />}
            <span className="solo-lectores">Menú</span>
          </button>
          <Escudo nombre={titulo} imagen={escudo} />
          <span>
            <strong className="marco__titulo">{titulo}</strong>
            {subtitulo && <span className="marco__subtitulo">{subtitulo}</span>}
          </span>
        </div>
        <div id={idMenu} className="marco__menu" onClick={(e) => alElegir(e, 'a')}>
          {menu}
        </div>
        <p className="marco__marca">SportGestor</p>
      </div>
      <div className="marco__cuerpo">
        {(barra || usuario) && (
          <header className={barra ? 'marco__barra' : 'marco__barra marco__barra--solo-usuario'}>
            {barra}
            {usuario && <div className="marco__usuario" onClick={(e) => alElegir(e, 'button')}>{usuario}</div>}
          </header>
        )}
        <main id="contenido" ref={contenido} className="marco__contenido" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
