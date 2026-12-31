import { IconPlus } from '@tabler/icons-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Buscador } from '../../componentes/ui/Buscador.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Paginador } from '../../componentes/ui/Paginador.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { useFiltros } from '../../componentes/useFiltros.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha } from '../../formato/fechas.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { nombreCompleto } from '../etiquetas.ts';
import { comoCategoria, FiltroDeCategoria } from '../FiltroDeCategoria.tsx';
import { EstadoDePedido } from './estado.tsx';
import { NuevoPedido } from './NuevoPedido.tsx';

/** P-13: los pedidos de indumentaria por alumno, fechas y categoría (CU-14, CU-27, #79). */
export function Pedidos() {
  const { filtro, pagina, poner, irAPagina, paraVolver } = useFiltros();
  const { sesion } = useSesion();
  const [texto, desde, hasta, categoria] = [filtro('texto'), filtro('desde'), filtro('hasta'), comoCategoria(filtro('categoria'))];
  const buscar = useCallback((escrito: string) => poner('texto', escrito), [poner]);
  /** El formulario abierto o el último que se cerró: se conserva para que el diálogo devuelva el foco. */
  const [formulario, setFormulario] = useState<{ clave: string; abierto: boolean } | null>(null);
  const [registrado, setRegistrado] = useState<Esquemas['PedidoDeIndumentaria'] | null>(null);
  const pedido = usePedido(
    useCallback(
      () =>
        datosDe(
          api.GET('/api/v1/pedidos-indumentaria', {
            params: { query: { pagina, ...(texto && { texto }), ...(desde && { desde }), ...(hasta && { hasta }), ...(categoria && { categoria: Number(categoria) }) } },
          }),
        ),
      [texto, desde, hasta, categoria, pagina],
    ),
  );

  return (
    <section className="panel">
      <div className="barra-de-listado">
        <h1>Pedidos de indumentaria</h1>
        {!sesion?.modoSoporte && (
          <Boton variante="principal" icono={<IconPlus aria-hidden="true" />} onClick={() => setFormulario({ clave: crypto.randomUUID(), abierto: true })}>Nuevo pedido</Boton>
        )}
      </div>
      {registrado && (
        <Aviso tipo="ok" accion={<Link to={`/indumentaria/${registrado.id}`} state={paraVolver}>Ver el pedido</Link>}>
          Quedó registrado el pedido de {registrado.alumno.nombre} {registrado.alumno.apellido} por {formatearPesos(registrado.importe)}.
        </Aviso>
      )}
      <div className="filtros">
        <Buscador etiqueta="Buscar" ayuda="Nombre, apellido o DNI del alumno." inicial={texto} alBuscar={buscar} />
        <Campo etiqueta="Desde">{(c) => <input {...c} type="date" value={desde} onChange={(e) => poner('desde', e.target.value)} />}</Campo>
        <Campo etiqueta="Hasta">{(c) => <input {...c} type="date" value={hasta} onChange={(e) => poner('hasta', e.target.value)} />}</Campo>
        <FiltroDeCategoria valor={categoria} alElegir={(valor) => poner('categoria', valor)} />
      </div>
      <ContenidoDePedido
        pedido={pedido}
        cargando="Buscando pedidos…"
        vacio={({ total }) =>
          total === 0 &&
          (texto || desde || hasta || categoria ? (
            <Vacio titulo="No encontramos pedidos">Probá con otras palabras, otras fechas u otra categoría.</Vacio>
          ) : (
            <Vacio titulo="Todavía no hay pedidos">Cargá el primero con “Nuevo pedido”.</Vacio>
          ))
        }
      >
        {(listado) => (
          <>
            <Tabla
              titulo={listado.total === 1 ? '1 pedido' : `${listado.total} pedidos`}
              filas={listado.datos}
              claveDe={(p) => p.id}
              columnas={[
                { titulo: 'Alumno', celda: (p) => <Link to={`/indumentaria/${p.id}`} state={paraVolver}>{nombreCompleto(p.alumno)}<span className="solo-lectores">, pedido del {formatearFecha(p.fecha)}</span></Link> },
                { titulo: 'Categoría', celda: (p) => p.categoria },
                { titulo: 'Fecha', celda: (p) => formatearFecha(p.fecha) },
                { titulo: 'Descripción', celda: (p) => p.descripcion ?? '—' },
                { titulo: 'Importe', numero: true, celda: (p) => formatearPesos(p.importe) },
                { titulo: 'Pagado', numero: true, celda: (p) => (Number(p.pagado) > 0 ? formatearPesos(p.pagado) : '—') },
                { titulo: 'Falta pagar', numero: true, celda: (p) => formatearPesos(p.saldo) },
                { titulo: 'Estado', celda: (p) => <EstadoDePedido pedido={p} /> },
              ]}
            />
            <Paginador listado={listado} alCambiar={irAPagina} />
          </>
        )}
      </ContenidoDePedido>
      {formulario && (
        <NuevoPedido
          key={formulario.clave}
          clave={formulario.clave}
          abierto={formulario.abierto}
          alCerrar={() => setFormulario((f) => f && { ...f, abierto: false })}
          alRecargar={pedido.reintentar}
          alRegistrar={(nuevo) => {
            setRegistrado(nuevo);
            pedido.reintentar();
          }}
        />
      )}
    </section>
  );
}
