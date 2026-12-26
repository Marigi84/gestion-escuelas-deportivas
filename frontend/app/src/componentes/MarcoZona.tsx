import { IconLogout, IconUserCircle } from '@tabler/icons-react';
import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { cerrarSesion, type ResultadoCierre } from '../sesion/cierre.ts';
import { crearTema, variablesDelTema } from '../estilos/tema.ts';
import { useSesion } from '../sesion/contexto.ts';
import { useSinConexion } from '../sin-conexion/useSinConexion.tsx';
import { CAMBIAR_CONTRASENA, ELEGIR_ESCUELA } from '../rutas/zonas.ts';
import { AvisoDeSoporte } from './AvisoDeSoporte.tsx';
import { AvisoSinCerrar } from './AvisoSinCerrar.tsx';
import { IndicadorConexion } from './IndicadorConexion.tsx';
import { Marco } from './Marco.tsx';
import { Menu } from './Menu.tsx';
import { menuDe } from './menus.ts';
import { Boton } from './ui/Boton.tsx';

/** Marco de cada zona con sesión: el menú del rol, la conexión y el usuario, con el color y el escudo de la escuela (#41). */
export function MarcoZona({ nombre }: { nombre: string }) {
  const { sesion, recargar } = useSesion();
  const [cierre, setCierre] = useState<ResultadoCierre | null>(null);
  const { enLinea } = useSinConexion();

  async function alCerrarSesion() {
    if (!sesion) return;
    const resultado = await cerrarSesion(sesion.usuarioId, sesion.escuela?.codigo);
    setCierre(resultado);
    if (resultado.cerrada) await recargar();
  }

  if (!sesion) return null;
  const barra = sesion.rol === 'admin' && <IndicadorConexion />;
  const usuario = (
    <>
      <span className="marco__sesion"><IconUserCircle aria-hidden="true" />{sesion.usuario}</span>
      {sesion.rol === 'admin' && sesion.puedeCambiarDeEscuela && <Link to={ELEGIR_ESCUELA}>Cambiar de escuela</Link>}
      {sesion.rol !== 'tutor' && !sesion.modoSoporte && <Link to={CAMBIAR_CONTRASENA}>Cambiar contraseña</Link>}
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
      {sesion.modoSoporte && sesion.escuela && <AvisoDeSoporte escuela={sesion.escuela.nombre} />}
      {cierre?.cerrada === false && <AvisoSinCerrar accion="cerrar la sesión" resultado={cierre} />}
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
