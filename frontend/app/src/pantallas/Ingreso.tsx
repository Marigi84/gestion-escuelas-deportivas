import { Navigate, useLocation, useParams } from 'react-router';
import { PantallaProvisoria } from '../componentes/PantallaProvisoria.tsx';
import { useSesion } from '../sesion/contexto.ts';
import { inicioDe } from '../rutas/zonas.ts';

function destinoGuardado(estado: unknown): string | undefined {
  return (estado as { desde?: string } | null)?.desde;
}

/** P-30: ingreso de administradores y del superadministrador. Si ya hay sesión, sigue de largo. */
export function Ingreso() {
  const { cargando, sesion } = useSesion();
  const { state } = useLocation();
  if (cargando) return <p className="cargando" role="status">Cargando…</p>;
  if (sesion && sesion.rol !== 'tutor') return <Navigate to={destinoGuardado(state) ?? inicioDe(sesion)} replace />;
  return <PantallaProvisoria id="P-30" titulo="Ingreso" issue={49} />;
}

/** P-35: ingreso al portal de una escuela, que se identifica por su código en la dirección. */
export function IngresoPortal() {
  const { cargando, sesion } = useSesion();
  const { escuela } = useParams();
  const { state } = useLocation();
  if (cargando) return <p className="cargando" role="status">Cargando…</p>;
  if (sesion?.rol === 'tutor' && sesion.escuela?.codigo === escuela) {
    return <Navigate to={destinoGuardado(state) ?? inicioDe(sesion)} replace />;
  }
  return <PantallaProvisoria id="P-35" titulo="Ingreso al portal" issue={88}><p>Escuela: {escuela}</p></PantallaProvisoria>;
}
