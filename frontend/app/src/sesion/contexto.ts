import { createContext, useContext } from 'react';
import type { Sesion } from './tipos.ts';

export interface EstadoSesion {
  cargando: boolean;
  sesion: Sesion | null;
  /** Vuelve a pedir la sesión, por ejemplo después de ingresar o de cambiar de escuela. */
  recargar: () => Promise<void>;
}

export const ContextoSesion = createContext<EstadoSesion | null>(null);

export function useSesion(): EstadoSesion {
  const estado = useContext(ContextoSesion);
  if (!estado) throw new Error('useSesion se usa dentro de ProveedorSesion');
  return estado;
}
