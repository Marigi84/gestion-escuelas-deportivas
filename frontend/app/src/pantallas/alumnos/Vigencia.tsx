import { useState } from 'react';
import { api, datosDe } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { useEnvio } from '../../componentes/useEnvio.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { debe, type ContextoDeFicha } from './ficha.ts';

/** Dar de baja, con motivo, o reactivar (CU-08, #60). */
export function Vigencia({ ficha, alCambiar }: ContextoDeFicha) {
  const { sesion } = useSesion();
  const [confirmando, setConfirmando] = useState(false);
  const { ocupado, listo, error, enviar } = useEnvio();
  const ruta = { params: { path: { id: ficha.id } } };
  const activo = ficha.estado === 'activo';
  if (sesion?.modoSoporte) return null;

  return (
    <>
      <AvisoDeError error={error} />
      {listo && activo && (
        <Aviso tipo={debe(ficha) ? 'atencion' : 'ok'}>
          {ficha.nombre} está activo otra vez, con sus datos.
          {debe(ficha) && ` Tiene una deuda anterior de ${formatearPesos(ficha.deuda.total)}: vos decidís si tiene que saldarla.`}
        </Aviso>
      )}
      <div className="acciones">
        {activo ? (
          <Boton onClick={() => setConfirmando(true)}>Dar de baja</Boton>
        ) : (
          <Boton
            variante="principal"
            ocupado={ocupado}
            textoOcupado="Reactivando…"
            onClick={() => void enviar(async () => alCambiar(await datosDe(api.POST('/api/v1/alumnos/{id}/reactivacion', ruta))))}
          >
            Reactivar
          </Boton>
        )}
      </div>
      <DialogoDeConfirmacion
        abierto={confirmando}
        titulo={`¿Dar de baja a ${ficha.nombre} ${ficha.apellido}?`}
        confirmar="Dar de baja"
        conMotivo
        alCerrar={() => setConfirmando(false)}
        alConfirmar={async (motivo) => alCambiar(await datosDe(api.POST('/api/v1/alumnos/{id}/baja', { ...ruta, body: { motivo } })))}
      >
        <p>Desde el mes que viene no se le generan más cuotas. Sus datos y su historial se conservan, y se puede reactivar.</p>
        {debe(ficha) && <p>Debe {formatearPesos(ficha.deuda.total)}. La deuda queda registrada y la puede pagar igual.</p>}
      </DialogoDeConfirmacion>
    </>
  );
}
