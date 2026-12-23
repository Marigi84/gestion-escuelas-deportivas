import { useId, type ReactNode } from 'react';

/** Lo que el control tiene que recibir para quedar asociado a su etiqueta, su ayuda y su error. */
export interface PropsControl {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

interface PropsCampo {
  etiqueta: ReactNode;
  ayuda?: ReactNode;
  error?: string | null;
  children: (control: PropsControl) => ReactNode;
}

/** Un campo de formulario: etiqueta siempre visible, ayuda opcional y el error debajo del control. */
export function Campo({ etiqueta, ayuda, error, children }: PropsCampo) {
  const id = useId();
  const descrito = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      {ayuda && (
        <p id={`${id}-ayuda`} className="campo__ayuda">
          {ayuda}
        </p>
      )}
      {children({ id, 'aria-describedby': descrito || undefined, 'aria-invalid': error ? true : undefined })}
      {error && (
        <p id={`${id}-error`} className="campo__error">
          <span className="solo-lectores">Error: </span>
          {error}
        </p>
      )}
    </div>
  );
}

interface PropsOpciones<V extends string> {
  etiqueta: string;
  nombre: string;
  opciones: { valor: V; texto: string }[];
  valor: V | null;
  alElegir: (valor: V) => void;
}

/** Una sola opción entre pocas (hasta cuatro), a la vista: por ejemplo, la forma de pago. */
export function Opciones<V extends string>({ etiqueta, nombre, opciones, valor, alElegir }: PropsOpciones<V>) {
  return (
    <fieldset className="opciones">
      <legend>{etiqueta}</legend>
      <div className="opciones__lista">
        {opciones.map((o) => (
          <label key={o.valor} className="opciones__opcion">
            <input type="radio" name={nombre} value={o.valor} checked={valor === o.valor} onChange={() => alElegir(o.valor)} />
            {o.texto}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
