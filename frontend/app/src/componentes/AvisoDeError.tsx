import { mensajeDeError } from '../api/errores.ts';

/** Muestra un error de la API con el código de la regla (por ejemplo, RN-12), o el aviso de que no hay conexión. */
export function AvisoDeError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p className="aviso aviso--error" role="alert">
      {mensajeDeError(error)}
    </p>
  );
}
