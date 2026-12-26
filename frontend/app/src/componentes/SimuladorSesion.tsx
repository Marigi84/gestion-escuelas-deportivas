import { useSesion } from '../sesion/contexto.ts';
import { guardarSesionSimulada, leerSesionSimulada } from '../sesion/fuentes.ts';

const OPCIONES: [string, string][] = [
  ['sin-sesion', 'Sin sesión'],
  ['admin', 'Administrador de Rojas FC'],
  ['admin-sin-escuela', 'Administrador sin escuela elegida'],
  ['tutor', 'Tutor de Rojas FC'],
  ['tutor-otra-escuela', 'Tutor de otra escuela'],
  ['superadmin', 'Superadministrador'],
  ['soporte', 'Superadministrador en modo soporte'],
];

/** Solo en desarrollo: elige una sesión de ejemplo para recorrer las zonas sin backend. */
export function SimuladorSesion() {
  const { recargar } = useSesion();
  return (
    <aside className="simulador" aria-label="Simulador de sesión (solo desarrollo)">
      <label>
        Sesión simulada{' '}
        <select
          defaultValue={leerSesionSimulada()}
          onChange={(e) => {
            guardarSesionSimulada(e.target.value);
            void recargar();
          }}
        >
          {OPCIONES.map(([valor, texto]) => (
            <option key={valor} value={valor}>
              {texto}
            </option>
          ))}
        </select>
      </label>
    </aside>
  );
}
