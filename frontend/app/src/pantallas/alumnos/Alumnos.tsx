import { IconPlus } from '@tabler/icons-react';
import { useCallback } from 'react';
import { Link } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Etiqueta } from '../../componentes/ui/Aviso.tsx';
import { Buscador } from '../../componentes/ui/Buscador.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Paginador } from '../../componentes/ui/Paginador.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { useFiltros } from '../../componentes/useFiltros.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearDni } from '../../formato/numeros.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { nombreCompleto } from '../etiquetas.ts';

type Estado = Esquemas['FichaDeAlumno']['estado'];

export function EstadoDeAlumno({ estado }: { estado: Estado }) {
  return estado === 'activo' ? <Etiqueta tipo="ok">Activo</Etiqueta> : <Etiqueta tipo="info">Dado de baja</Etiqueta>;
}

const pedirCategorias = () => datosDe(api.GET('/api/v1/categorias'));

/** P-04: buscar alumnos (CU-08, CU-20, #58). Muestra los activos, salvo que se elija otra cosa. */
export function Alumnos() {
  const { filtro, pagina, poner, irAPagina, paraVolver } = useFiltros();
  const { sesion } = useSesion();
  const [texto, categoria, elegido] = [filtro('texto'), filtro('categoria'), filtro('estado')];
  const estado = elegido === 'baja' || elegido === 'todos' ? elegido : 'activo';
  const categorias = usePedido(pedirCategorias);
  const buscar = useCallback((escrito: string) => poner('texto', escrito), [poner]);
  const pedido = usePedido(
    useCallback(
      () =>
        datosDe(
          api.GET('/api/v1/alumnos', {
            params: { query: { pagina, ...(texto && { texto }), ...(categoria && { categoria: Number(categoria) }), ...(estado !== 'todos' && { estado }) } },
          }),
        ),
      [texto, categoria, estado, pagina],
    ),
  );

  return (
    <section className="panel">
      <div className="barra-de-listado">
        <h1>Alumnos</h1>
        {!sesion?.modoSoporte && <Link to="/alumnos/nuevo" className="boton boton--principal"><IconPlus aria-hidden="true" />Nuevo alumno</Link>}
      </div>
      <div className="filtros">
        <Buscador etiqueta="Buscar" ayuda="Nombre, apellido o DNI del alumno o de un tutor." inicial={texto} alBuscar={buscar} />
        <Campo etiqueta="Categoría">
          {(c) => (
            <select {...c} value={categoria} onChange={(e) => poner('categoria', e.target.value)}>
              <option value="">Todas</option>
              {categorias.estado === 'listo'
                ? categorias.datos.categorias.map((una) => (
                    <option key={una.categoria} value={una.categoria}>
                      {una.categoria} ({una.activos === 1 ? '1 activo' : `${una.activos} activos`})
                    </option>
                  ))
                : categoria && <option value={categoria}>{categoria}</option>}
            </select>
          )}
        </Campo>
        <Campo etiqueta="Estado">
          {(c) => (
            <select {...c} value={estado} onChange={(e) => poner('estado', e.target.value === 'activo' ? '' : e.target.value)}>
              <option value="activo">Activos</option>
              <option value="baja">Dados de baja</option>
              <option value="todos">Todos</option>
            </select>
          )}
        </Campo>
      </div>
      <ContenidoDePedido
        pedido={pedido}
        cargando="Buscando alumnos…"
        vacio={({ total }) =>
          total === 0 &&
          (texto || categoria || estado !== 'activo' ? (
            <Vacio titulo="No encontramos alumnos">Probá con otras palabras, otra categoría u otro estado.</Vacio>
          ) : (
            <Vacio titulo="No hay alumnos activos">Cargá el primero con “Nuevo alumno”.</Vacio>
          ))
        }
      >
        {(listado) => (
          <>
            <Tabla
              titulo={listado.total === 1 ? '1 alumno' : `${listado.total} alumnos`}
              filas={listado.datos}
              claveDe={(a) => a.id}
              columnas={[
                { titulo: 'Alumno', celda: (a) => <Link to={`/alumnos/${a.id}`} state={paraVolver}>{nombreCompleto(a)}</Link> },
                { titulo: 'DNI', celda: (a) => formatearDni(a.dni) },
                { titulo: 'Categoría', celda: (a) => a.categoria },
                { titulo: 'Tutores', celda: (a) => a.tutores.map((t) => `${t.nombre} ${t.apellido}`).join(', ') || '—' },
                { titulo: 'Estado', celda: (a) => <EstadoDeAlumno estado={a.estado} /> },
              ]}
            />
            <Paginador listado={listado} alCambiar={irAPagina} />
          </>
        )}
      </ContenidoDePedido>
    </section>
  );
}
