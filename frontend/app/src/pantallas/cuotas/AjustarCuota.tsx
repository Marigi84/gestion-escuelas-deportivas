import { useState } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { formatearPesos, importeParaEditar, leerImporteOCero, sumar } from '../../formato/importes.ts';

type Cuota = Esquemas['Cuota'];

interface Props {
  cuota: Cuota;
  abierto: boolean;
  alCerrar: () => void;
  alAjustar: (cuota: Cuota) => void;
  /** La cuota cambió mientras tanto: hay que volver a pedirla. */
  alRecargar: () => void;
}

/** Cambia el importe de una cuota, con motivo (RN-33, #69). */
export function AjustarCuota({ cuota, abierto, alCerrar, alAjustar, alRecargar }: Props) {
  const [escrito, setEscrito] = useState<string | null>(null);
  const [revisado, setRevisado] = useState(false);
  const texto = escrito ?? importeParaEditar(cuota.importe);
  const importe = leerImporteOCero(texto);
  const pagado = sumar(cuota.pagos.filter((p) => !p.deRecargo).map((p) => p.importe));
  const error = importe === null ? 'Escribí un importe, por ejemplo 15.000. Puede ser 0.' : importe === cuota.importe ? 'Escribí un importe distinto del que ya tiene.' : null;

  function cerrar() {
    setEscrito(null);
    setRevisado(false);
    alCerrar();
  }

  return (
    <DialogoDeConfirmacion
      abierto={abierto}
      titulo={`Ajustar la cuota de ${cuota.alumno.nombre} ${cuota.alumno.apellido}`}
      confirmar="Guardar el ajuste"
      variante="principal"
      conMotivo
      revisar={() => {
        setRevisado(true);
        return error === null;
      }}
      alCerrar={cerrar}
      alDesactualizarse={alRecargar}
      alConfirmar={async (motivo) =>
        alAjustar(await datosDe(api.POST('/api/v1/cuotas/{id}/ajustes', { params: { path: { id: cuota.id } }, body: { importeAnterior: cuota.importe, importeNuevo: importe ?? '', motivo } })))
      }
    >
      <p>Ahora es de {formatearPesos(cuota.importe)}. El cambio vale solo para esta cuota y queda en el historial.</p>
      {Number(cuota.recargo) > 0 && <p>El recargo ya aplicado no cambia. Si no corresponde, condonalo o anulalo aparte.</p>}
      {importe !== null && Number(importe) < Number(pagado) && <p>Ya pagó más que eso: la diferencia pasa a otras cuotas que deba o queda a su favor.</p>}
      <Campo etiqueta="Importe nuevo ($)" error={revisado ? error : null}>
        {(c) => <input {...c} inputMode="decimal" autoComplete="off" maxLength={16} value={texto} onChange={(e) => setEscrito(e.target.value)} />}
      </Campo>
    </DialogoDeConfirmacion>
  );
}
