import { IconCash, IconClock, IconHome, IconLogout, IconUserCircle, IconUsers } from '@tabler/icons-react';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { cerrarSesion, type ResultadoCierre } from '../sesion/cierre.ts';
import { crearTema, variablesDelTema } from '../estilos/tema.ts';
import { useSesion } from '../sesion/contexto.ts';
import { AvisoDeError } from './AvisoDeError.tsx';
import { IndicadorConexion } from './IndicadorConexion.tsx';
import { Marco } from './Marco.tsx';
import { Aviso } from './ui/Aviso.tsx';
import { Boton } from './ui/Boton.tsx';

/**
 * Marco de cada zona con sesión, con el estilo de la guía (#43). El menú completo y el desplegable del celular
 * llegan con #41, y el color y el escudo de la escuela, cuando la API los devuelva: mientras tanto usa el de SportGestor.
 */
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

  const menu = esAdmin && (
    <nav className="menu" aria-label="Menú de administración">
      <NavLink to="/" end><IconHome aria-hidden="true" />Inicio</NavLink>
      <NavLink to="/alumnos"><IconUsers aria-hidden="true" />Alumnos</NavLink>
      <NavLink to="/cobros/nuevo"><IconCash aria-hidden="true" />Registrar pago</NavLink>
      <NavLink to="/cobros/pendientes"><IconClock aria-hidden="true" />Pagos pendientes</NavLink>
    </nav>
  );
  const barra = (
    <>
      {esAdmin && <IndicadorConexion />}
      <span className="marco__sesion"><IconUserCircle aria-hidden="true" />{sesion?.usuario}</span>
      {esAdmin && (
        <Boton icono={<IconLogout aria-hidden="true" />} onClick={() => void alCerrarSesion()}>
          Cerrar sesión
        </Boton>
      )}
    </>
  );

  return (
    <Marco titulo={sesion?.escuela?.nombre ?? 'SportGestor'} subtitulo={nombre} menu={menu} barra={barra}>
      {cierre?.cerrada === false && cierre.motivo === 'error' && <AvisoDeError error={cierre.error} />}
      {cierre?.cerrada === false && cierre.motivo === 'pagos-sin-enviar' && (
        <Aviso tipo="error">
          No se puede cerrar la sesión: hay {cierre.cantidad} {cierre.cantidad === 1 ? 'pago' : 'pagos'} sin enviar. Envialos o descartalos uno
          por uno en <Link to="/cobros/pendientes">Pagos pendientes de envío</Link>.
        </Aviso>
      )}
      {cierre?.cerrada === false && cierre.motivo === 'sin-conexion' && (
        <Aviso tipo="error">No se puede cerrar la sesión sin conexión. Probá de nuevo cuando vuelva internet.</Aviso>
      )}
      <Outlet />
    </Marco>
  );
}

/** Marco de las pantallas sin sesión (ingreso, registro, contraseña). */
export function MarcoAbierto() {
  return (
    <main className="abierto" style={variablesDelTema(crearTema(null))}>
      <Outlet />
    </main>
  );
}
