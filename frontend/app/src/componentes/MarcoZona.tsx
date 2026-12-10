import { Outlet } from 'react-router';
import { useSesion } from '../sesion/contexto.ts';

/** Marco mínimo de cada zona con sesión. La barra superior y el menú reales llegan con #41. */
export function MarcoZona({ nombre }: { nombre: string }) {
  const { sesion } = useSesion();
  return (
    <div className="marco">
      <header className="marco__barra">
        <span className="marco__zona">{nombre}</span>
        <span className="marco__sesion">
          {sesion?.escuela?.nombre ? `${sesion.escuela.nombre} · ` : ''}
          {sesion?.usuario}
        </span>
      </header>
      <main className="marco__contenido">
        <Outlet />
      </main>
    </div>
  );
}

/** Marco de las pantallas sin sesión (ingreso, registro, contraseña). */
export function MarcoAbierto() {
  return (
    <main className="abierto">
      <Outlet />
    </main>
  );
}
