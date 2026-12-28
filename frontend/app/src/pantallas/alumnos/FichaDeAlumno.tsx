import { useCallback, useState } from 'react';
import { NavLink, Outlet, useParams } from 'react-router';
import { api, datosDe } from '../../api/cliente.ts';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { usePedido } from '../../componentes/usePedido.ts';
import { VolverAlListado } from '../VolverAlListado.tsx';
import { EstadoDeAlumno } from './Alumnos.tsx';
import type { ContextoDeFicha, Ficha } from './ficha.ts';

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
  return (
    <>
      <h1>{ficha.nombre} {ficha.apellido}</h1>
      <p><EstadoDeAlumno estado={ficha.estado} /> Categoría {ficha.categoria}</p>
      <nav className="pestanas" aria-label="Secciones de la ficha">
        <NavLink to={`/alumnos/${ficha.id}`} end>Datos</NavLink>
        <NavLink to={`/alumnos/${ficha.id}/familia`}>Familia</NavLink>
      </nav>
      <Outlet context={{ ficha, alCambiar: setFicha } satisfies ContextoDeFicha} />
    </>
  );
}
