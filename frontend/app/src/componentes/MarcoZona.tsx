import { IconLogout, IconUserCircle } from '@tabler/icons-react';
import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { cerrarSesion, type ResultadoCierre } from '../sesion/cierre.ts';
import { crearTema, variablesDelTema } from '../estilos/tema.ts';
import { useSesion } from '../sesion/contexto.ts';
import { useSinConexion } from '../sin-conexion/useSinConexion.tsx';
import { AvisoDeError } from './AvisoDeError.tsx';
import { IndicadorConexion } from './IndicadorConexion.tsx';
import { Marco } from './Marco.tsx';
import { Menu } from './Menu.tsx';
import { menuDe } from './menus.ts';
import { Aviso } from './ui/Aviso.tsx';
import { Boton } from './ui/Boton.tsx';

/** Marco de cada zona con sesión: el menú del rol, la conexión y el usuario, con el color y el escudo de la escuela (#41). */
export function MarcoZona({ nombre }: { nombre: string }) {
  const { sesion, recargar } = useSesion();
  const [cierre, setCierre] = useState<ResultadoCierre | null>(null);
  const { enLinea } = useSinConexion();

  async function alCerrarSesion() {
    if (!sesion) return;
    const resultado = await cerrarSesion(sesion.usuario);
    setCierre(resultado);
    if (resultado.cerrada) await recargar();
  }

  if (!sesion) return null;
  const barra = sesion.rol === 'admin' && <IndicadorConexion />;
  const usuario = (
    <>
      <span className="marco__sesion"><IconUserCircle aria-hidden="true" />{sesion.usuario}</span>
      <Boton icono={<IconLogout aria-hidden="true" />} onClick={() => void alCerrarSesion()}>
        Cerrar sesión
      </Boton>
    </>
  );

  return (
    <Marco
      color={sesion.escuela?.color}
      escudo={sesion.escuela?.escudo}
      titulo={sesion.escuela?.nombre ?? 'SportGestor'}
      subtitulo={nombre}
      // El portal y la plataforma no funcionan sin conexión: ahí el menú no se apaga.
      menu={<Menu menu={menuDe(sesion)} enLinea={enLinea || sesion.rol !== 'admin'} />}
      barra={barra}
      usuario={usuario}
    >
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
