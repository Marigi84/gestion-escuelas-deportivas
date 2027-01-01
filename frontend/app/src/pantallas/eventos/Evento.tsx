import { useCallback, useState } from 'react';
import { useParams } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha } from '../../formato/fechas.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { VolverAlListado } from '../VolverAlListado.tsx';
import { DialogoDeEvento } from './DialogoDeEvento.tsx';
import { Participantes } from './Participantes.tsx';

/** P-12: un evento, sus datos y sus participantes (CU-13, CU-26). */
export function Evento() {
  const { id = '' } = useParams();
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/eventos/{id}', { params: { path: { id } } })), [id]));
  return (
    <>
      <VolverAlListado ruta="/eventos">Volver a Eventos</VolverAlListado>
      <ContenidoDePedido pedido={pedido} cargando="Cargando el evento…" vacio={() => null}>
        {(evento) => <Contenido key={evento.id} inicial={evento} alRecargar={pedido.reintentar} />}
      </ContenidoDePedido>
    </>
  );
}

function Contenido({ inicial, alRecargar }: { inicial: Esquemas['Evento']; alRecargar: () => void }) {
  const { sesion } = useSesion();
  const [evento, setEvento] = useState(inicial);
  const [modificando, setModificando] = useState(false);
  const [guardado, setGuardado] = useState(false);
  /** Sin volver a mostrar "Cargando". Si falla, quedan los datos que había. */
  const actualizar = () => datosDe(api.GET('/api/v1/eventos/{id}', { params: { path: { id: evento.id } } })).then(setEvento, () => undefined);

  return (
    <>
      <h1>{evento.nombre}</h1>
      {guardado && <Aviso tipo="ok">Los cambios quedaron guardados.</Aviso>}
      <section className="panel" aria-label="Datos del evento">
        <dl className="datos">
          <dt>Fecha</dt>
          <dd>{formatearFecha(evento.fecha)}</dd>
          <dt>Precio</dt>
          <dd>{formatearPesos(evento.precio)}</dd>
          {evento.descripcion && <><dt>Descripción</dt><dd>{evento.descripcion}</dd></>}
          <dt>Anotados</dt>
          <dd>{evento.anotados}</dd>
        </dl>
        {!sesion?.modoSoporte && <Boton onClick={() => setModificando(true)}>Modificar el evento</Boton>}
      </section>
      <Participantes evento={evento} alCambiar={() => {
          setGuardado(false);
          void actualizar();
        }} />
      <DialogoDeEvento
        evento={evento}
        abierto={modificando}
        alCerrar={() => setModificando(false)}
        alRecargar={alRecargar}
        alGuardar={(nuevo) => {
          setEvento(nuevo);
          setGuardado(true);
        }}
      />
    </>
  );
}
