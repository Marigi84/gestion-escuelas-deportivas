import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha, formatearFechaHora } from '../../formato/fechas.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { VolverAlListado } from '../VolverAlListado.tsx';
import { EstadoDePedido } from './estado.tsx';

/** P-13: un pedido con sus pagos, y su anulación (CU-14, #79). */
export function DetalleDePedido() {
  const { id = '' } = useParams();
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/pedidos-indumentaria/{id}', { params: { path: { id } } })), [id]));
  return (
    <>
      <VolverAlListado ruta="/indumentaria">Volver a Pedidos de indumentaria</VolverAlListado>
      <ContenidoDePedido pedido={pedido} cargando="Cargando el pedido…" vacio={() => null}>
        {(datos) => <Contenido key={datos.id} inicial={datos} alRecargar={pedido.reintentar} />}
      </ContenidoDePedido>
    </>
  );
}

function Contenido({ inicial, alRecargar }: { inicial: Esquemas['PedidoDeIndumentaria']; alRecargar: () => void }) {
  const { sesion } = useSesion();
  const [anulado, setAnulado] = useState<Esquemas['PedidoDeIndumentaria'] | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const pedido = anulado ?? inicial;
  const { alumno, anulacion } = pedido;

  // El botón que se tocó desaparece: el foco pasa al título.
  useEffect(() => {
    if (anulado) titulo.current?.focus();
  }, [anulado]);

  return (
    <>
      <div className="ficha__estado">
        <h1 ref={titulo} tabIndex={-1}>Pedido del {formatearFecha(pedido.fecha)}</h1>
        <EstadoDePedido pedido={pedido} />
      </div>
      <p><Link to={`/alumnos/${alumno.id}`}>{alumno.nombre} {alumno.apellido}</Link></p>
      {anulado && <Aviso tipo="ok">El pedido quedó anulado.</Aviso>}
      <section className="panel" aria-label="Datos del pedido">
        <dl className="datos">
          {pedido.descripcion && <><dt>Descripción</dt><dd>{pedido.descripcion}</dd></>}
          <dt>Importe</dt>
          <dd>{formatearPesos(pedido.importe)}</dd>
          <dt>Pagado</dt>
          <dd>{formatearPesos(pedido.pagado)}</dd>
          <dt>Falta pagar</dt>
          <dd><strong>{formatearPesos(pedido.saldo)}</strong></dd>
          {anulacion && <><dt>Anulado</dt><dd>{[formatearFechaHora(anulacion.en), anulacion.por].filter(Boolean).join(', ')}: {anulacion.motivo}</dd></>}
        </dl>
        {pedido.estado === 'vigente' && !sesion?.modoSoporte && <Boton onClick={() => setConfirmando(true)}>Anular el pedido</Boton>}
      </section>

      <section className="panel" aria-labelledby="titulo-pagos">
        <h2 id="titulo-pagos">Pagos</h2>
        {pedido.pagos.length === 0 ? (
          <p>Todavía no tiene pagos.</p>
        ) : (
          <Tabla
            titulo="Lo que se pagó de este pedido"
            filas={pedido.pagos}
            claveDe={(p) => p.id}
            columnas={[
              { titulo: 'Fecha', celda: (p) => formatearFecha(p.fecha) },
              { titulo: 'Forma de pago', celda: (p) => p.formaDePago },
              { titulo: 'Importe', numero: true, celda: (p) => formatearPesos(p.importe) },
            ]}
          />
        )}
      </section>

      <DialogoDeConfirmacion
        abierto={confirmando}
        titulo={`¿Anular el pedido de ${alumno.nombre} ${alumno.apellido}?`}
        confirmar="Anular el pedido"
        conMotivo
        alCerrar={() => setConfirmando(false)}
        alDesactualizarse={alRecargar}
        alConfirmar={async (motivo) =>
          setAnulado(await datosDe(api.POST('/api/v1/pedidos-indumentaria/{id}/anulacion', { params: { path: { id: pedido.id } }, body: { motivo } })))
        }
      >
        <p>Deja de deber {formatearPesos(pedido.saldo)}. El pedido queda en el historial, anulado.</p>
      </DialogoDeConfirmacion>
    </>
  );
}
