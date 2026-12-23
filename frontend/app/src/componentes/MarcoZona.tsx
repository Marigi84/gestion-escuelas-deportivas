import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { cerrarSesion, type ResultadoCierre } from '../sesion/cierre.ts';
import { useSesion } from '../sesion/contexto.ts';
import { AvisoDeError } from './AvisoDeError.tsx';
import { IndicadorConexion } from './IndicadorConexion.tsx';

/** Marco mínimo de cada zona con sesión. La barra superior y el menú reales llegan con #41. */
export function MarcoZona({ nombre }: { nombre: string }) {
  const { sesion, recargar } = useSesion();
  const [cierre, setCierre] = useState<ResultadoCierre | null>(null);
  const esAdmin = sesion?.rol === 'admin';

  async function alCerrarSesion() {
    if (!sesion) return;
    const resultado = await cerrarSesion(sesion.usuario);
    setCierre(resultado);
    if (resultado.cerrada) await recargar();
  }

  return (
    <div className="marco">
      <header className="marco__barra">
        <span className="marco__zona">{nombre}</span>
        <span className="marco__sesion">
          {sesion?.escuela?.nombre ? `${sesion.escuela.nombre} · ` : ''}
          {sesion?.usuario}
        </span>
        {esAdmin && (
          <>
            <IndicadorConexion />
            <button type="button" className="boton boton--claro" onClick={() => void alCerrarSesion()}>
              Cerrar sesión
            </button>
          </>
        )}
      </header>
      {esAdmin && (
        <nav className="marco__menu" aria-label="Menú de administración">
          <NavLink to="/" end>Inicio</NavLink>
          <NavLink to="/alumnos">Alumnos</NavLink>
          <NavLink to="/cobros/nuevo">Registrar pago</NavLink>
          <NavLink to="/cobros/pendientes">Pagos pendientes</NavLink>
        </nav>
      )}
      {cierre?.cerrada === false && cierre.motivo === 'error' && <AvisoDeError error={cierre.error} />}
      {cierre?.cerrada === false && cierre.motivo !== 'error' && (
        <div className="aviso aviso--error" role="alert">
          {cierre.motivo === 'pagos-sin-enviar' && (
            <p>
              No se puede cerrar la sesión: hay {cierre.cantidad} {cierre.cantidad === 1 ? 'pago' : 'pagos'} sin enviar. Envialos o descartalos
              uno por uno en <Link to="/cobros/pendientes">Pagos pendientes de envío</Link>.
            </p>
          )}
          {cierre.motivo === 'sin-conexion' && <p>No se puede cerrar la sesión sin conexión. Probá de nuevo cuando vuelva internet.</p>}
        </div>
      )}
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
