import { IconEye } from '@tabler/icons-react';
import { useState } from 'react';
import { useSesion } from '../sesion/contexto.ts';
import type { ResultadoCierre } from '../sesion/cierre.ts';
import { salirDeSoporte } from '../sesion/soporte.ts';
import { AvisoSinCerrar } from './AvisoSinCerrar.tsx';
import { Boton } from './ui/Boton.tsx';

/** Fijo arriba en todas las pantallas mientras dura el modo soporte (RN-43). */
export function AvisoDeSoporte({ escuela }: { escuela: string }) {
  const { recargar } = useSesion();
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<ResultadoCierre | null>(null);

  async function salir() {
    setOcupado(true);
    const salida = await salirDeSoporte();
    setResultado(salida);
    setOcupado(false);
    if (salida.cerrada) await recargar();
  }

  return (
    <>
      <section className="aviso-soporte" aria-label="Modo soporte">
        <p>
          <IconEye aria-hidden="true" />
          <span><strong>Modo soporte.</strong> Estás viendo {escuela}, solo para consultar.</span>
        </p>
        <Boton ocupado={ocupado} textoOcupado="Saliendo…" onClick={() => void salir()}>Salir del modo soporte</Boton>
      </section>
      {resultado?.cerrada === false && <AvisoSinCerrar accion="salir del modo soporte" resultado={resultado} />}
    </>
  );
}
