import type { ReactNode } from 'react';
import { AvisoDeError } from '../AvisoDeError.tsx';
import type { Pedido } from '../usePedido.ts';
import { Boton } from './Boton.tsx';

/** Carga: filas grises mientras llegan los datos. */
export function Cargando({ texto = 'Cargando…', filas = 3 }: { texto?: string; filas?: number }) {
  return (
    <div className="esqueleto" role="status">
      <span className="solo-lectores">{texto}</span>
      {Array.from({ length: filas }, (_, i) => (
        <span key={i} className="esqueleto__fila" aria-hidden="true" />
      ))}
    </div>
  );
}

/** Vacío: qué falta y qué hacer, con las acciones sugeridas. */
export function Vacio({ titulo, children, acciones }: { titulo: string; children: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="vacio">
      <p className="vacio__titulo">{titulo}</p>
      <p>{children}</p>
      {acciones && <div className="acciones">{acciones}</div>}
    </div>
  );
}

/** Error al cargar un listado o un panel: qué pasó, con el código de la regla si lo hay, y reintentar. */
export function ErrorAlCargar({ error, alReintentar }: { error: unknown; alReintentar: () => void }) {
  return (
    <div>
      <AvisoDeError error={error} />
      <Boton onClick={alReintentar}>Reintentar</Boton>
    </div>
  );
}

interface PropsContenidoDePedido<T> {
  pedido: Pedido<T>;
  /** Qué se está cargando: "Cargando alumnos…". */
  cargando: string;
  /** Qué mostrar si no hay datos, o `null` si hay. */
  vacio: (datos: T) => ReactNode;
  children: (datos: T) => ReactNode;
}

/** Un listado o un panel en todos sus estados: carga, error con reintento, vacío y con datos. */
export function ContenidoDePedido<T>({ pedido, cargando, vacio, children }: PropsContenidoDePedido<T>) {
  if (pedido.estado === 'cargando') return <Cargando texto={cargando} />;
  if (pedido.estado === 'error') return <ErrorAlCargar error={pedido.error} alReintentar={pedido.reintentar} />;
  return vacio(pedido.datos) || children(pedido.datos);
}
