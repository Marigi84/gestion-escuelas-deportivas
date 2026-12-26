import { IconPlus } from '@tabler/icons-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso, Etiqueta } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { Dialogo } from '../../componentes/ui/Dialogo.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Paginador } from '../../componentes/ui/Paginador.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha } from '../../formato/fechas.ts';
import { FormularioDeEscuela } from './FormularioDeEscuela.tsx';

type Estado = Esquemas['DetalleDeEscuela']['estado'];

export function EstadoDeEscuela({ estado }: { estado: Estado }) {
  return estado === 'activa' ? <Etiqueta tipo="ok">Activa</Etiqueta> : <Etiqueta tipo="info">Dada de baja</Etiqueta>;
}

/** P-27: las escuelas de la plataforma y el alta de una nueva con su primer administrador (#55). */
export function Escuelas() {
  const [estado, setEstado] = useState<Estado | ''>('');
  const [pagina, setPagina] = useState(0);
  const [creando, setCreando] = useState(false);
  const [creada, setCreada] = useState<{ escuela: string; mail: string; mailEnviado: boolean } | null>(null);
  const pedido = usePedido(
    useCallback(() => datosDe(api.GET('/api/v1/plataforma/escuelas', { params: { query: { pagina, ...(estado && { estado }) } } })), [estado, pagina]),
  );

  return (
    <section className="panel">
      <h1>Escuelas</h1>
      {creada &&
        (creada.mailEnviado ? (
          <Aviso tipo="ok">{creada.escuela} quedó creada. Le enviamos un mail a {creada.mail} para que empiece.</Aviso>
        ) : (
          <Aviso tipo="atencion">
            {creada.escuela} quedó creada, pero no se pudo enviar el mail a {creada.mail}. Pedile que entre a SportGestor y use “Olvidé mi contraseña”.
          </Aviso>
        ))}
      <div className="barra-de-listado">
        <Campo etiqueta="Estado">
          {(c) => (
            <select
              {...c}
              value={estado}
              onChange={(e) => {
                setEstado(e.target.value as Estado | '');
                setPagina(0);
              }}
            >
              <option value="">Todas</option>
              <option value="activa">Activas</option>
              <option value="baja">Dadas de baja</option>
            </select>
          )}
        </Campo>
        <Boton variante="principal" icono={<IconPlus aria-hidden="true" />} onClick={() => setCreando(true)}>Nueva escuela</Boton>
      </div>
      <ContenidoDePedido
        pedido={pedido}
        cargando="Cargando escuelas…"
        vacio={({ total }) =>
          total === 0 &&
          (estado ? <Vacio titulo="No hay escuelas con ese estado">Probá con otro filtro.</Vacio> : <Vacio titulo="Todavía no hay escuelas">Creá la primera con “Nueva escuela”.</Vacio>)
        }
      >
        {(listado) => (
          <>
            <Tabla
              titulo={listado.total === 1 ? '1 escuela' : `${listado.total} escuelas`}
              filas={listado.datos}
              claveDe={(e) => e.id}
              columnas={[
                { titulo: 'Nombre', celda: (e) => <Link to={`/plataforma/escuelas/${e.id}`}>{e.nombre}</Link> },
                { titulo: 'Estado', celda: (e) => <EstadoDeEscuela estado={e.estado} /> },
                { titulo: 'Alta', celda: (e) => formatearFecha(e.fechaAlta) },
                { titulo: 'Límite para reactivar', celda: (e) => (e.fechaLimite ? formatearFecha(e.fechaLimite) : '—') },
              ]}
            />
            <Paginador listado={listado} alCambiar={setPagina} />
          </>
        )}
      </ContenidoDePedido>
      <Dialogo abierto={creando} titulo="Nueva escuela" alCerrar={() => setCreando(false)}>
        <FormularioDeEscuela
          alCancelar={() => setCreando(false)}
          alCrear={(datos) => {
            setCreada(datos);
            setCreando(false);
            pedido.reintentar();
          }}
        />
      </Dialogo>
    </section>
  );
}
