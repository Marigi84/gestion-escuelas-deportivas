import { IconPlus } from '@tabler/icons-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Paginador } from '../../componentes/ui/Paginador.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { useFiltros } from '../../componentes/useFiltros.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha } from '../../formato/fechas.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { DialogoDeEvento } from './DialogoDeEvento.tsx';

/** P-11: los eventos de la escuela, por fecha (CU-13, #77). */
export function Eventos() {
  const { filtro, pagina, poner, irAPagina, paraVolver } = useFiltros();
  const { sesion } = useSesion();
  const [desde, hasta] = [filtro('desde'), filtro('hasta')];
  const [creando, setCreando] = useState(false);
  const [creado, setCreado] = useState<Esquemas['Evento'] | null>(null);
  const pedido = usePedido(
    useCallback(() => datosDe(api.GET('/api/v1/eventos', { params: { query: { pagina, ...(desde && { desde }), ...(hasta && { hasta }) } } })), [desde, hasta, pagina]),
  );

  return (
    <section className="panel">
      <div className="barra-de-listado">
        <h1>Eventos</h1>
        {!sesion?.modoSoporte && <Boton variante="principal" icono={<IconPlus aria-hidden="true" />} onClick={() => setCreando(true)}>Nuevo evento</Boton>}
      </div>
      {creado && <Aviso tipo="ok" accion={<Link to={`/eventos/${creado.id}`} state={paraVolver}>Ver y anotar alumnos</Link>}>Quedó creado el evento {creado.nombre}.</Aviso>}
      <div className="filtros">
        <Campo etiqueta="Desde">{(c) => <input {...c} type="date" value={desde} onChange={(e) => poner('desde', e.target.value)} />}</Campo>
        <Campo etiqueta="Hasta">{(c) => <input {...c} type="date" value={hasta} onChange={(e) => poner('hasta', e.target.value)} />}</Campo>
      </div>
      <ContenidoDePedido
        pedido={pedido}
        cargando="Buscando eventos…"
        vacio={({ total }) =>
          total === 0 &&
          (desde || hasta ? (
            <Vacio titulo="No encontramos eventos">Probá con otras fechas.</Vacio>
          ) : (
            <Vacio titulo="Todavía no hay eventos">Cargá un torneo, un campamento o un viaje con “Nuevo evento”.</Vacio>
          ))
        }
      >
        {(listado) => (
          <>
            <Tabla
              titulo={listado.total === 1 ? '1 evento' : `${listado.total} eventos`}
              filas={listado.datos}
              claveDe={(e) => e.id}
              columnas={[
                { titulo: 'Evento', celda: (e) => <Link to={`/eventos/${e.id}`} state={paraVolver}>{e.nombre}</Link> },
                { titulo: 'Fecha', celda: (e) => formatearFecha(e.fecha) },
                { titulo: 'Precio', numero: true, celda: (e) => formatearPesos(e.precio) },
                { titulo: 'Anotados', numero: true, celda: (e) => e.anotados },
              ]}
            />
            <Paginador listado={listado} alCambiar={irAPagina} />
          </>
        )}
      </ContenidoDePedido>
      <DialogoDeEvento
        abierto={creando}
        alCerrar={() => setCreando(false)}
        alGuardar={(evento) => {
          setCreado(evento);
          pedido.reintentar();
        }}
      />
    </section>
  );
}
