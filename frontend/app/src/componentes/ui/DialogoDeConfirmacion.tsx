import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { ErrorDeApi } from '../../api/errores.ts';
import { AvisoDeError } from '../AvisoDeError.tsx';
import { irAlPrimerError } from '../useEnvio.ts';
import { Boton } from './Boton.tsx';
import { Campo } from './Campo.tsx';
import { Dialogo } from './Dialogo.tsx';

interface PropsContenido {
  /** El botón que hace la acción: "Anular pago". */
  confirmar: string;
  textoOcupado?: string;
  cancelar?: string;
  /** `principal` si se puede corregir después. */
  variante?: 'peligro' | 'principal';
  /** Pide el motivo, que es obligatorio. */
  conMotivo?: boolean;
  /** Controla los campos que estén en `children`. Si devuelve `false`, no se confirma y el foco va al primer error. */
  revisar?: () => boolean;
  /** Hace la acción. Si falla, el diálogo queda abierto con el error y lo escrito. Si sale bien, se cierra. */
  alConfirmar: (motivo: string) => Promise<unknown> | void;
  alCerrar: () => void;
  /** Otra persona lo cambió mientras tanto (409): al cerrar, después de leer el error, hay que volver a pedir los datos. */
  alDesactualizarse?: () => void;
  /** Qué se va a afectar. */
  children: ReactNode;
}

interface PropsConfirmacion extends PropsContenido {
  abierto: boolean;
  /** La acción, en forma de pregunta: "¿Anular este pago?". */
  titulo: string;
}

/** Los motivos se guardan en columnas de 200 caracteres. */
const LARGO_DEL_MOTIVO = 200;

/** Confirmación de lo que no se puede deshacer: dice qué se afecta y, si corresponde, pide el motivo (#42). */
export function DialogoDeConfirmacion({ abierto, titulo, alDesactualizarse, ...contenido }: PropsConfirmacion) {
  const [ocupado, setOcupado] = useState(false);
  const [desactualizado, setDesactualizado] = useState(false);

  function cerrar() {
    contenido.alCerrar();
    if (desactualizado) alDesactualizarse?.();
    setDesactualizado(false);
  }

  return (
    <Dialogo abierto={abierto} titulo={titulo} alCerrar={cerrar} ocupado={ocupado}>
      <Contenido {...contenido} alCerrar={cerrar} ocupado={ocupado} setOcupado={setOcupado} setDesactualizado={setDesactualizado} />
    </Dialogo>
  );
}

/** Aparte del diálogo para que cada vez que se abre empiece vacío. */
function Contenido({ confirmar, textoOcupado = 'Guardando…', cancelar = 'Cancelar', variante = 'peligro', conMotivo = false, revisar, alConfirmar, alCerrar, children, ocupado, setOcupado, setDesactualizado }: Omit<PropsContenido, 'alDesactualizarse'> & { ocupado: boolean; setOcupado: (ocupado: boolean) => void; setDesactualizado: (desactualizado: boolean) => void }) {
  const idMotivo = useId();
  const [faltaMotivo, setFaltaMotivo] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const completo = revisar?.() ?? true;
    const campo = evento.currentTarget.elements.namedItem(idMotivo) as HTMLInputElement | null;
    const motivo = campo?.value.trim() ?? '';
    const falta = conMotivo && motivo === '';
    setFaltaMotivo(falta);
    if (falta || !completo) return irAlPrimerError(formulario);
    setError(null);
    setDesactualizado(false);
    setOcupado(true);
    try {
      await alConfirmar(motivo);
      setOcupado(false);
      alCerrar();
    } catch (e) {
      setOcupado(false);
      setError(e);
      setDesactualizado(e instanceof ErrorDeApi && e.estado === 409);
    }
  }

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate>
      {children}
      {conMotivo && (
        <Campo etiqueta="Motivo" error={faltaMotivo ? 'Escribí el motivo.' : null}>
          {(c) => <input {...c} name={idMotivo} autoComplete="off" maxLength={LARGO_DEL_MOTIVO} required readOnly={ocupado} />}
        </Campo>
      )}
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={alCerrar} disabled={ocupado}>{cancelar}</Boton>
        <Boton variante={variante} type="submit" ocupado={ocupado} textoOcupado={textoOcupado}>{confirmar}</Boton>
      </div>
    </form>
  );
}
