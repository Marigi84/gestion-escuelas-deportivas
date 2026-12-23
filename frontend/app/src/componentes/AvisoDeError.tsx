import { mensajeDeError } from '../api/errores.ts';
import { Aviso } from './ui/Aviso.tsx';

/** Muestra un error de la API con el código de la regla (por ejemplo, RN-12), o el aviso de que no hay conexión. */
export function AvisoDeError({ error }: { error: unknown }) {
  if (!error) return null;
  return <Aviso tipo="error">{mensajeDeError(error)}</Aviso>;
}
