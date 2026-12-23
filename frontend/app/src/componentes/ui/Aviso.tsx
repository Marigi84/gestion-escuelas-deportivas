import { IconAlertCircle, IconAlertTriangle, IconCircleCheck, IconInfoCircle, IconWifiOff } from '@tabler/icons-react';
import type { ReactNode } from 'react';

export type TipoAviso = 'ok' | 'error' | 'atencion' | 'info' | 'sin-conexion';

const ICONOS = { ok: IconCircleCheck, error: IconAlertCircle, atencion: IconAlertTriangle, info: IconInfoCircle, 'sin-conexion': IconWifiOff };

interface PropsAviso {
  tipo: TipoAviso;
  children: ReactNode;
  /** Botón o enlace para resolver lo que dice el aviso. */
  accion?: ReactNode;
}

/** Mensaje cerca de la acción que lo generó. Los errores se anuncian enseguida; el resto, cuando el lector termina. */
export function Aviso({ tipo, children, accion }: PropsAviso) {
  const Icono = ICONOS[tipo];
  return (
    <div className={`aviso aviso--${tipo}`}>
      <Icono aria-hidden="true" />
      <div className="aviso__texto" role={tipo === 'error' ? 'alert' : 'status'}>
        {children}
      </div>
      {accion}
    </div>
  );
}

/** Estado corto dentro de una lista o una tabla. Siempre con texto: el color solo acompaña. */
export function Etiqueta({ tipo, children }: { tipo: TipoAviso; children: ReactNode }) {
  const Icono = ICONOS[tipo];
  return (
    <span className={`etiqueta etiqueta--${tipo}`}>
      <Icono aria-hidden="true" />
      {children}
    </span>
  );
}
