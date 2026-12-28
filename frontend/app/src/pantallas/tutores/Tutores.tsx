import { useCallback } from 'react';
import { Link } from 'react-router';
import { api, datosDe } from '../../api/cliente.ts';
import { Buscador } from '../../componentes/ui/Buscador.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Paginador } from '../../componentes/ui/Paginador.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { useFiltros } from '../../componentes/useFiltros.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearDni } from '../../formato/numeros.ts';
import { nombreCompleto } from '../etiquetas.ts';

/** P-07: buscar tutores (CU-07, #62). */
export function Tutores() {
  const { filtro, pagina, poner, irAPagina, paraVolver } = useFiltros();
  const texto = filtro('texto');
  const buscar = useCallback((escrito: string) => poner('texto', escrito), [poner]);
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/tutores', { params: { query: { pagina, ...(texto && { texto }) } } })), [texto, pagina]));

  return (
    <section className="panel">
      <h1>Tutores</h1>
      <p className="pantalla__nota">Para agregar uno, entrá a la ficha del alumno, en la pestaña Familia.</p>
      <div className="filtros">
        <Buscador etiqueta="Buscar" ayuda="Nombre, apellido o DNI del tutor o de un alumno." inicial={texto} alBuscar={buscar} />
      </div>
      <ContenidoDePedido
        pedido={pedido}
        cargando="Buscando tutores…"
        vacio={({ total }) =>
          total === 0 &&
          (texto ? <Vacio titulo="No encontramos tutores">Probá con otras palabras.</Vacio> : <Vacio titulo="Todavía no hay tutores">Se cargan con cada alumno.</Vacio>)
        }
      >
        {(listado) => (
          <>
            <Tabla
              titulo={listado.total === 1 ? '1 tutor' : `${listado.total} tutores`}
              filas={listado.datos}
              claveDe={(t) => t.id}
              columnas={[
                { titulo: 'Tutor', celda: (t) => <Link to={`/tutores/${t.id}`} state={paraVolver}>{nombreCompleto(t)}</Link> },
                { titulo: 'DNI', celda: (t) => formatearDni(t.dni) },
                { titulo: 'Teléfono', celda: (t) => t.telefono },
                { titulo: 'Mail', celda: (t) => t.mail ?? '—' },
                { titulo: 'Alumnos', celda: (t) => t.alumnos.map((a) => `${a.nombre} ${a.apellido}`).join(', ') },
              ]}
            />
            <Paginador listado={listado} alCambiar={irAPagina} />
          </>
        )}
      </ContenidoDePedido>
    </section>
  );
}
