import { IconChevronDown } from '@tabler/icons-react';
import { useId, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import type { GrupoDeMenu, MenuDeZona, OpcionDeMenu } from './menus.ts';

interface PropsMenu {
  menu: MenuDeZona;
  /** Sin conexión solo quedan activas las opciones que funcionan sin internet (RNF-26). */
  enLinea: boolean;
}

/** Opciones que siguen marcadas en las pantallas de adentro: las pestañas de la configuración, las fichas y cada mes. */
const CON_SUBPANTALLAS = ['/configuracion', '/alumnos', '/tutores', '/cuotas', '/cuotas/meses', '/eventos', '/indumentaria'];
/** La dirección de los meses empieza igual que la de las cuotas, pero es otra opción. */
const esExacta = (ruta: string, pathname: string) => !CON_SUBPANTALLAS.includes(ruta) || (ruta === '/cuotas' && pathname.startsWith('/cuotas/meses'));
const esLaActual = (ruta: string, pathname: string) => pathname === ruta || (!esExacta(ruta, pathname) && pathname.startsWith(`${ruta}/`));

export function Menu({ menu, enLinea }: PropsMenu) {
  return (
    <nav className="menu" aria-label={menu.nombre}>
      {!enLinea && <p className="menu__nota">Sin conexión solo se puede cobrar.</p>}
      <ul>
        {menu.entradas.map((entrada) => (
          <li key={entrada.texto}>
            {'opciones' in entrada ? (
              <Grupo grupo={entrada} enLinea={enLinea} />
            ) : (
              <Opcion opcion={entrada} enLinea={enLinea} icono={<entrada.icono aria-hidden="true" />} />
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Opcion({ opcion, enLinea, icono }: { opcion: OpcionDeMenu; enLinea: boolean; icono?: ReactNode }) {
  const { pathname } = useLocation();
  if (!enLinea && !opcion.sinConexion) return <Apagada icono={icono}>{opcion.texto}</Apagada>;
  return (
    <NavLink to={opcion.ruta} end={esExacta(opcion.ruta, pathname)} className="menu__opcion">
      {icono}
      {opcion.texto}
    </NavLink>
  );
}

function Apagada({ icono, children }: { icono?: ReactNode; children: ReactNode }) {
  return (
    <span className="menu__opcion menu__opcion--apagada">
      {icono}
      {children}
      <span className="solo-lectores"> (necesita conexión)</span>
    </span>
  );
}

/** Abierto al empezar: el grupo de la pantalla actual y Cobros, que es lo que más se usa. */
function Grupo({ grupo, enLinea }: { grupo: GrupoDeMenu; enLinea: boolean }) {
  const { pathname } = useLocation();
  const id = useId();
  const [elegido, setElegido] = useState<boolean | null>(null);
  const contieneLaActual = grupo.opciones.some((o) => esLaActual(o.ruta, pathname));
  const abierto = elegido ?? (contieneLaActual || grupo.texto === 'Cobros');
  const icono = <grupo.icono aria-hidden="true" />;

  if (!enLinea && !grupo.opciones.some((o) => o.sinConexion)) return <Apagada icono={icono}>{grupo.texto}</Apagada>;
  return (
    <>
      <button type="button" className="menu__opcion" aria-expanded={abierto} aria-controls={id} onClick={() => setElegido(!abierto)}>
        {icono}
        {grupo.texto}
        <IconChevronDown className="menu__flecha" aria-hidden="true" />
      </button>
      <ul id={id} hidden={!abierto}>
        {grupo.opciones.map((o) => (
          <li key={o.ruta}>
            <Opcion opcion={o} enLinea={enLinea} />
          </li>
        ))}
      </ul>
    </>
  );
}
