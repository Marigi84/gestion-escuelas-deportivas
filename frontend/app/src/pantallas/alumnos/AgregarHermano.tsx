import { useCallback, useState } from 'react';
import { api, datosDe } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Buscador } from '../../componentes/ui/Buscador.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { nombreCompleto } from '../etiquetas.ts';

interface Props {
  /** Para sugerir primero a los del mismo apellido. */
  apellido: string;
  /** Los que no se ofrecen: el propio alumno y los que ya son sus hermanos. */
  menos?: string[];
  alCancelar: () => void;
  alElegir: (hermano: { id: string; nombre: string; apellido: string }) => Promise<void> | void;
}

/** Los que se muestran por búsqueda. Si no aparece, se escribe algo más. */
const RESULTADOS = 8;

/** Empieza por los del mismo apellido, que es lo más común. */
export function AgregarHermano({ apellido, menos = [], alCancelar, alElegir }: Props) {
  const [texto, setTexto] = useState(apellido);
  const { ocupado, error, enviar } = useEnvio();
  const pedido = usePedido(
    useCallback(
      () => (texto ? datosDe(api.GET('/api/v1/alumnos', { params: { query: { texto, tamano: 50 } } })) : Promise.resolve({ datos: [], pagina: 0, tamano: 50, total: 0 })),
      [texto],
    ),
  );

  return (
    <>
      <Buscador etiqueta="Buscar alumno" ayuda="Nombre, apellido o DNI. También por sus tutores." inicial={apellido} alBuscar={setTexto} />
      <ContenidoDePedido
        pedido={pedido}
        cargando="Buscando alumnos…"
        vacio={({ datos }) => datos.every(({ id }) => menos.includes(id)) && <Vacio titulo="No encontramos otros alumnos">Probá con otro nombre, apellido o DNI.</Vacio>}
      >
        {({ datos }) => (
          <ul className="resultados">
            {datos.filter(({ id }) => !menos.includes(id)).slice(0, RESULTADOS).map((a) => (
              <li key={a.id}>
                <span>{nombreCompleto(a)} ({a.categoria}{a.estado === 'baja' && ', dado de baja'})</span>
                <Boton aria-label={`Elegir a ${a.nombre} ${a.apellido}`} disabled={ocupado} onClick={() => void enviar(async () => alElegir(a))}>Elegir</Boton>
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
