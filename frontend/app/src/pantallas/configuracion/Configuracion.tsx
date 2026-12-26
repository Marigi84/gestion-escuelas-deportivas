import { NavLink, Outlet } from 'react-router';
import { SoloLecturaEnSoporte } from '../../componentes/SoloLectura.tsx';

const SECCIONES = [
  { ruta: '/configuracion', texto: 'Datos y escudo' },
  { ruta: '/configuracion/cobro', texto: 'Cobro' },
  { ruta: '/configuracion/disciplinas', texto: 'Disciplinas' },
];

/** P-20: configuración de la escuela (CU-21). Cada pestaña tiene su dirección. */
export function Configuracion() {
  return (
    <>
      <h1>Configuración de la escuela</h1>
      <nav className="pestanas" aria-label="Secciones de la configuración">
        {SECCIONES.map(({ ruta, texto }) => (
          <NavLink key={ruta} to={ruta} end>{texto}</NavLink>
        ))}
      </nav>
      <SoloLecturaEnSoporte etiqueta="Configuración">
        <Outlet />
      </SoloLecturaEnSoporte>
    </>
  );
}
