import { Navigate, Outlet, useLocation, useParams } from 'react-router';
import { useSesion } from '../sesion/contexto.ts';
import { destinoSiNoPuede, type Zona } from './zonas.ts';

/** Portero de cada zona: muestra sus pantallas solo si la sesión corresponde (ADR-011). */
export function RutaProtegida({ zona }: { zona: Zona }) {
  const { cargando, sesion } = useSesion();
  const { escuela } = useParams();
  const ubicacion = useLocation();

  if (cargando) return <p className="cargando" role="status">Cargando…</p>;

  const destino = destinoSiNoPuede(sesion, zona, escuela);
  if (destino) {
    // Guarda a dónde quería ir, para volver ahí después de ingresar.
    return <Navigate to={destino} replace state={{ desde: ubicacion.pathname + ubicacion.search }} />;
  }
  return <Outlet />;
}
