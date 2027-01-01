import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { useEnvio } from '../../componentes/useEnvio.ts';
import { BuscarAlumno } from '../BuscarAlumno.tsx';

interface Props {
  /** Para sugerir primero a los del mismo apellido. */
  apellido: string;
  /** Los que no se ofrecen: el propio alumno y los que ya son sus hermanos. */
  menos?: string[];
  alCancelar: () => void;
  alElegir: (hermano: { id: string; nombre: string; apellido: string }) => Promise<void> | void;
}

/** Empieza por los del mismo apellido, que es lo más común. */
export function AgregarHermano({ apellido, menos, alCancelar, alElegir }: Props) {
  const { ocupado, error, enviar } = useEnvio();
  return (
    <>
      <BuscarAlumno inicial={apellido} menos={menos} ocupado={ocupado} alElegir={(a) => void enviar(async () => alElegir(a))} />
      <p className="pantalla__nota">Si ya tiene otros hermanos cargados, quedan todos en el mismo grupo.</p>
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={alCancelar} disabled={ocupado}>Cancelar</Boton>
      </div>
    </>
  );
}
