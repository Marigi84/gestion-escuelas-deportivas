import { useCallback, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router';
import { api, datosDe } from '../../api/cliente.ts';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { formatearPesos } from '../../formato/importes.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { VolverAlListado } from '../VolverAlListado.tsx';
import { EstadoDeAlumno } from './Alumnos.tsx';
import { debe, type ContextoDeFicha, type Ficha } from './ficha.ts';
import { Vigencia } from './Vigencia.tsx';

/** P-06: la ficha de un alumno. Cada pestaña tiene su dirección. Las demás se suman en sus issues. */
export function FichaDeAlumno() {
  const { id = '' } = useParams();
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/alumnos/{id}', { params: { path: { id } } })), [id]));
  return (
    <>
      <VolverAlListado ruta="/alumnos">Volver a Alumnos</VolverAlListado>
      <ContenidoDePedido pedido={pedido} cargando="Cargando la ficha…" vacio={() => null}>
        {(ficha) => <Contenido key={ficha.id} inicial={ficha} />}
      </ContenidoDePedido>
    </>
  );
}

function Contenido({ inicial }: { inicial: Ficha }) {
  const [ficha, setFicha] = useState(inicial);
  const { sesion } = useSesion();
  return (
    <>
      <h1>{ficha.nombre} {ficha.apellido}</h1>
      <p className="ficha__estado">
        <EstadoDeAlumno estado={ficha.estado} />
        <span>Categoría {ficha.categoria}</span>
        {debe(ficha) && <span>Debe {formatearPesos(ficha.deuda.total)}</span>}
        {Number(ficha.deuda.aFavor) > 0 && <span>Tiene {formatearPesos(ficha.deuda.aFavor)} a favor</span>}
        <Link to={{ pathname: '/cuotas', search: new URLSearchParams({ texto: ficha.dni, periodo: 'todos' }).toString() }}>Ver sus cuotas</Link>
      </p>
      <Vigencia ficha={ficha} alCambiar={setFicha} />
      <nav className="pestanas" aria-label="Secciones de la ficha">
        <NavLink to={`/alumnos/${ficha.id}`} end>Datos</NavLink>
        <NavLink to={`/alumnos/${ficha.id}/familia`}>Familia</NavLink>
        {!sesion?.modoSoporte && <NavLink to={`/alumnos/${ficha.id}/salud`}>Salud</NavLink>}
        <NavLink to={`/alumnos/${ficha.id}/permanencias`}>Permanencias</NavLink>
      </nav>
      <Outlet context={{ ficha, alCambiar: setFicha } satisfies ContextoDeFicha} />
    </>
  );
}
