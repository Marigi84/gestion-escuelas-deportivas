import { useId } from 'react';
import { Campo } from '../../componentes/ui/Campo.tsx';

const PARENTESCOS = ['Madre', 'Padre', 'Abuela', 'Abuelo', 'Tía', 'Tío', 'Tutor legal'];

/** Qué es el tutor del alumno. Sugiere los más comunes y admite cualquier otro. */
export function CampoDeParentesco({ valor, alCambiar, revisado }: { valor: string; alCambiar: (valor: string) => void; revisado: boolean }) {
  const id = useId();
  return (
    <>
      <Campo etiqueta="Parentesco" ayuda="Por ejemplo, madre o abuelo." error={revisado && valor.trim() === '' ? 'Escribí el parentesco.' : null}>
        {(c) => <input {...c} list={id} autoComplete="off" maxLength={30} value={valor} onChange={(e) => alCambiar(e.target.value)} />}
      </Campo>
      <datalist id={id}>
        {PARENTESCOS.map((uno) => <option key={uno} value={uno} />)}
      </datalist>
    </>
  );
}
