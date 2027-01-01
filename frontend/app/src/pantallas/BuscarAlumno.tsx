import { useCallback, useState, type ReactNode } from 'react';
import { api, datosDe, type Esquemas } from '../api/cliente.ts';
import { Boton } from '../componentes/ui/Boton.tsx';
import { Buscador } from '../componentes/ui/Buscador.tsx';
import { ContenidoDePedido, Vacio } from '../componentes/ui/Estados.tsx';
import { usePedido } from '../componentes/usePedido.ts';
import { nombreCompleto } from './etiquetas.ts';

type Alumno = Esquemas['ListadoDeAlumnos']['datos'][number];

interface Props {
  /** Lo que ya viene escrito. */
  inicial?: string;
  /** Los que no se ofrecen. */
  menos?: string[];
  soloActivos?: boolean;
  error?: string | null;
  ocupado?: boolean;
  alElegir: (alumno: Alumno) => void;
  /** Qué mostrar sin nada escrito. Si falta, se muestra que no hay resultados. */
  sinTexto?: ReactNode;
}

/** Los que se muestran por búsqueda. Si no aparece, se escribe algo más. */
const RESULTADOS = 8;

/** Busca un alumno para elegirlo, adentro de un diálogo. */
export function BuscarAlumno({ inicial = '', menos = [], soloActivos = false, error, ocupado = false, alElegir, sinTexto }: Props) {
  const [texto, setTexto] = useState(inicial);
  const pedido = usePedido(
    useCallback(
      () =>
        texto
          ? datosDe(api.GET('/api/v1/alumnos', { params: { query: { texto, ...(soloActivos && { estado: 'activo' as const }), tamano: 50 } } }))
          : Promise.resolve({ datos: [], pagina: 0, tamano: 50, total: 0 }),
      [texto, soloActivos],
    ),
  );

  return (
    <>
      <Buscador etiqueta="Buscar alumno" ayuda="Nombre, apellido o DNI. También por sus tutores." error={error} inicial={inicial} alBuscar={setTexto} />
      {!texto && sinTexto !== undefined ? sinTexto : (
        <ContenidoDePedido
          pedido={pedido}
          cargando="Buscando alumnos…"
          vacio={({ datos }) => datos.every(({ id }) => menos.includes(id)) && <Vacio titulo={soloActivos ? 'No encontramos alumnos activos' : 'No encontramos otros alumnos'}>Probá con otro nombre, apellido o DNI.</Vacio>}
        >
          {({ datos }) => (
            <ul className="resultados">
              {datos.filter(({ id }) => !menos.includes(id)).slice(0, RESULTADOS).map((a) => (
                <li key={a.id}>
                  <span>{nombreCompleto(a)} ({a.categoria}{a.estado === 'baja' && ', dado de baja'})</span>
                  <Boton aria-label={`Elegir a ${a.nombre} ${a.apellido}`} disabled={ocupado} onClick={() => alElegir(a)}>Elegir</Boton>
                </li>
              ))}
            </ul>
          )}
        </ContenidoDePedido>
      )}
    </>
  );
}
