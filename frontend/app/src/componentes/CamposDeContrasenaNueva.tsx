import { useState } from 'react';
import { LARGO_MINIMO } from '../sesion/contrasena.ts';
import { Campo } from './ui/Campo.tsx';

export interface ContrasenaNueva {
  nueva: string;
  repetida: string;
}

/** Qué falta para poder enviarla, o `null` si está bien. */
export function errorDeLaNueva({ nueva }: ContrasenaNueva): string | null {
  return nueva.length < LARGO_MINIMO ? `Escribí ${LARGO_MINIMO} caracteres o más.` : null;
}

export function errorDeLaRepetida({ nueva, repetida }: ContrasenaNueva): string | null {
  return nueva === repetida ? null : 'Las dos contraseñas no son iguales.';
}

interface Props {
  valor: ContrasenaNueva;
  alCambiar: (valor: ContrasenaNueva) => void;
  /** Muestra lo que falta: recién después de intentar enviar. */
  revisado: boolean;
}

/** La contraseña nueva escrita dos veces, con la opción de verla (P-22 y P-32). */
export function CamposDeContrasenaNueva({ valor, alCambiar, revisado }: Props) {
  const [visible, setVisible] = useState(false);
  const tipo = visible ? 'text' : 'password';
  return (
    <>
      <Campo etiqueta="Contraseña nueva" ayuda={`${LARGO_MINIMO} caracteres o más. No uses una fácil de adivinar, como “12345678”.`} error={revisado ? errorDeLaNueva(valor) : null}>
        {(control) => (
          <input {...control} type={tipo} autoComplete="new-password" autoCapitalize="none" spellCheck={false} maxLength={72} value={valor.nueva} onChange={(e) => alCambiar({ ...valor, nueva: e.target.value })} />
        )}
      </Campo>
      <Campo etiqueta="Repetir la contraseña nueva" error={revisado ? errorDeLaRepetida(valor) : null}>
        {(control) => (
          <input {...control} type={tipo} autoComplete="new-password" autoCapitalize="none" spellCheck={false} maxLength={72} value={valor.repetida} onChange={(e) => alCambiar({ ...valor, repetida: e.target.value })} />
        )}
      </Campo>
      <label className="casilla">
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
        Mostrar la contraseña
      </label>
    </>
  );
}
