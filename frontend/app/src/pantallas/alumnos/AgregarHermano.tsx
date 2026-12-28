import { useCallback, useState } from 'react';
import { api, datosDe } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Buscador } from '../../componentes/ui/Buscador.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { nombreCompleto } from '../etiquetas.ts';
import type { Ficha } from './ficha.ts';

interface Props {
  ficha: Ficha;
  alCancelar: () => void;
  alAgregar: (ficha: Ficha, nombre: string) => void;
}

/** Los que se muestran por búsqueda. Si no aparece, se escribe algo más. */
const RESULTADOS = 8;

/** Empieza por los del mismo apellido, que es lo más común. */
export function AgregarHermano({ ficha, alCancelar, alAgregar }: Props) {
  const [texto, setTexto] = useState(ficha.apellido);
  const { ocupado, error, enviar } = useEnvio();
  const yaEstan = [ficha.id, ...ficha.hermanos.map(({ id }) => id)];
  const pedido = usePedido(
    useCallback(
      () => (texto ? datosDe(api.GET('/api/v1/alumnos', { params: { query: { texto, tamano: 50 } } })) : Promise.resolve({ datos: [], pagina: 0, tamano: 50, total: 0 })),
      [texto],
    ),
  );

  const agregar = (id: string, nombre: string) =>
    void enviar(async () =>
      alAgregar(await datosDe(api.POST('/api/v1/alumnos/{id}/hermanos', { params: { path: { id: ficha.id } }, body: { alumnoId: id } })), nombre),
    );

  return (
    <>
      <Buscador etiqueta="Buscar alumno" ayuda="Nombre, apellido o DNI. También por sus tutores." inicial={ficha.apellido} alBuscar={setTexto} />
      <ContenidoDePedido
        pedido={pedido}
        cargando="Buscando alumnos…"
        vacio={({ datos }) => datos.every(({ id }) => yaEstan.includes(id)) && <Vacio titulo="No encontramos otros alumnos">Probá con otro nombre, apellido o DNI.</Vacio>}
      >
        {({ datos }) => (
          <ul className="resultados">
            {datos.filter(({ id }) => !yaEstan.includes(id)).slice(0, RESULTADOS).map((a) => (
              <li key={a.id}>
                <span>{nombreCompleto(a)} ({a.categoria}{a.estado === 'baja' && ', dado de baja'})</span>
                <Boton aria-label={`Elegir a ${a.nombre} ${a.apellido}`} disabled={ocupado} onClick={() => agregar(a.id, a.nombre)}>Elegir</Boton>
              </li>
            ))}
          </ul>
        )}
      </ContenidoDePedido>
      <p className="pantalla__nota">Si ya tiene otros hermanos cargados, quedan todos en el mismo grupo.</p>
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={alCancelar} disabled={ocupado}>Cancelar</Boton>
      </div>
    </>
  );
}
