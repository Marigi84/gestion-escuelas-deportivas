import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { usePedido } from '../../componentes/usePedido.ts';
import { nombreDelMes } from '../../formato/fechas.ts';
import { formatearPesos, importeParaEditar, leerImporte } from '../../formato/importes.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { nombreCompleto } from '../etiquetas.ts';
import { ERROR_DE_MONTO } from './Monto.tsx';

type SinCuotaDelMes = Esquemas['AlumnosSinCuota']['alumnos'][number];

export const pedirSinCuota = async (periodo: string): Promise<SinCuotaDelMes[]> =>
  (await datosDe(api.GET('/api/v1/meses/{periodo}/alumnos-sin-cuota', { params: { path: { periodo } } }))).alumnos;

/** Los alumnos activos que no tienen cuota de un mes abierto, por ejemplo porque entraron después (RN-30, #69). */
export function SinCuota({ periodo, alAgregar }: { periodo: string; alAgregar: (cuota: Esquemas['Cuota']) => Promise<void> }) {
  const { sesion } = useSesion();
  const pedido = usePedido(useCallback(() => pedirSinCuota(periodo), [periodo]));
  /** Se conserva al cerrar: si el diálogo se desmontara abierto, no devolvería el foco al botón. */
  const [elegido, setElegido] = useState<SinCuotaDelMes | null>(null);
  const [abierto, setAbierto] = useState(false);
  const alumnos = pedido.estado === 'listo' ? pedido.datos : [];
  const elegir = (alumno: SinCuotaDelMes) => {
    setElegido(alumno);
    setAbierto(true);
  };
  const faltan = alumnos.filter((a) => !a.anulada).length;

  return (
    <>
      {pedido.estado === 'error' && <Aviso tipo="error" accion={<Boton onClick={pedido.reintentar}>Reintentar</Boton>}>No pudimos comprobar si falta la cuota de algún alumno.</Aviso>}
      {elegido && (
        <AgregarCuota
          key={elegido.id}
          periodo={periodo}
          alumno={elegido}
          abierto={abierto}
          alCerrar={() => setAbierto(false)}
          alRecargar={pedido.reintentar}
          alAgregar={async (cuota) => {
            await alAgregar(cuota);
            pedido.reintentar();
          }}
        />
      )}
      {alumnos.length > 0 && (
        <section className="panel" aria-labelledby="titulo-sin-cuota">
          <h2 id="titulo-sin-cuota">Alumnos activos sin cuota de este mes</h2>
          {faltan > 0 && <Aviso tipo="atencion">{faltan === 1 ? 'Hay 1 alumno' : `Hay ${faltan} alumnos`} sin cuota. Si entraron con el mes empezado, agregales la cuota con el importe que corresponda.</Aviso>}
          <ul className="lista-de-acciones">
            {alumnos.map((a) => (
              <li key={a.id}>
                <span><Link to={`/alumnos/${a.id}`}>{nombreCompleto(a)}</Link>{a.anulada && ' (tenía una y se anuló)'}</span>
                {!sesion?.modoSoporte && <Boton onClick={() => elegir(a)}>Agregar cuota{' '}<span className="solo-lectores">de {a.nombre} {a.apellido}</span></Boton>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function AgregarCuota({ periodo, alumno, abierto, alCerrar, alRecargar, alAgregar }: { periodo: string; alumno: SinCuotaDelMes; abierto: boolean; alCerrar: () => void; alRecargar: () => void; alAgregar: (cuota: Esquemas['Cuota']) => Promise<void> }) {
  const [escrito, setEscrito] = useState(importeParaEditar(alumno.importeSugerido));
  const [revisado, setRevisado] = useState(false);
  const importe = leerImporte(escrito);
  return (
    <DialogoDeConfirmacion
      abierto={abierto}
      titulo={`Agregar la cuota de ${nombreDelMes(periodo)}`}
      confirmar="Agregar cuota"
      variante="principal"
      revisar={() => {
        setRevisado(true);
        return importe !== null;
      }}
      alCerrar={alCerrar}
      alDesactualizarse={alRecargar}
      alConfirmar={async () => alAgregar(await datosDe(api.POST('/api/v1/cuotas', { body: { periodo, alumnoId: alumno.id, importe: importe ?? '' } })))}
    >
      <p>{alumno.nombre} {alumno.apellido}. La cuota completa es de {formatearPesos(alumno.importeSugerido)}. Si entró con el mes empezado, escribí la parte que le corresponde.</p>
      <Campo etiqueta="Importe ($)" error={revisado && !importe ? ERROR_DE_MONTO : null}>
        {(c) => <input {...c} inputMode="decimal" autoComplete="off" maxLength={16} value={escrito} onChange={(e) => setEscrito(e.target.value)} />}
      </Campo>
    </DialogoDeConfirmacion>
  );
}
