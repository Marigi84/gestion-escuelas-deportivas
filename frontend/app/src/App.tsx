import { RouterProvider, createBrowserRouter } from 'react-router';
import { SimuladorSesion } from './componentes/SimuladorSesion.tsx';
import { rutas } from './rutas/rutas.tsx';
import { sesionDelBackend, sesionSimulada } from './sesion/fuentes.ts';
import { ProveedorSesion } from './sesion/ProveedorSesion.tsx';
import { ProveedorSinConexion } from './sin-conexion/useSinConexion.tsx';

/** En desarrollo la sesión es simulada, salvo que se pida usar el backend con VITE_USAR_BACKEND=si. */
const simular = import.meta.env.DEV && import.meta.env.VITE_USAR_BACKEND !== 'si';
const router = createBrowserRouter(rutas);

export function App() {
  return (
    <ProveedorSesion fuente={simular ? sesionSimulada : sesionDelBackend}>
      <ProveedorSinConexion sinServidor={simular}>
        <RouterProvider router={router} />
      </ProveedorSinConexion>
      {simular && <SimuladorSesion />}
    </ProveedorSesion>
  );
}
