import { useEffect, useRef, useState } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { hoyEnArgentina } from '../../formato/fechas.ts';
import { leerImporte } from '../../formato/importes.ts';
import { BuscarAlumno } from '../BuscarAlumno.tsx';
import { nombreCompleto } from '../etiquetas.ts';

interface Props {
  /** Identifica este formulario: si el envío se repite, el pedido queda una sola vez. */
  clave: string;
  abierto: boolean;
  alCerrar: () => void;
  alRegistrar: (pedido: Esquemas['PedidoDeIndumentaria']) => void;
  /** Ya estaba registrado con otros datos: hay que volver a pedir la lista. */
  alRecargar: () => void;
}

type Elegido = { id: string; nombre: string; apellido: string };

/** El formulario de un pedido (CU-14, #79). Se monta de nuevo, vacío, cada vez que se abre. */
export function NuevoPedido({ clave, abierto, alCerrar, alRegistrar, alRecargar }: Props) {
  const hoy = hoyEnArgentina();
  const [alumno, setAlumno] = useState<Elegido | null>(null);
  const [fecha, setFecha] = useState(hoy);
  const [escrito, setEscrito] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [revisado, setRevisado] = useState(false);
  const importe = leerImporte(escrito);
  const errorDeFecha = !fecha || fecha > hoy ? 'Elegí el día de hoy o uno anterior.' : null;

  // El botón que se tocó desaparece: el foco sigue en lo que viene.
  const campoDeFecha = useRef<HTMLInputElement>(null);
  const busqueda = useRef<HTMLDivElement>(null);
  const antes = useRef(alumno);
  useEffect(() => {
    if (antes.current === alumno) return;
    antes.current = alumno;
    if (alumno) campoDeFecha.current?.focus();
    else busqueda.current?.querySelector('input')?.focus();
  }, [alumno]);

  return (
    <DialogoDeConfirmacion
      abierto={abierto}
      titulo="Nuevo pedido"
      confirmar="Registrar el pedido"
      variante="principal"
      revisar={() => {
        setRevisado(true);
        return alumno !== null && errorDeFecha === null && importe !== null;
      }}
      alCerrar={alCerrar}
      alDesactualizarse={alRecargar}
      alConfirmar={async () =>
        alRegistrar(
          await datosDe(
            api.POST('/api/v1/pedidos-indumentaria', { body: { clave, alumnoId: alumno?.id ?? '', fecha, importe: importe ?? '', descripcion: descripcion.trim() || null } }),
          ),
        )
      }
    >
      {alumno ? (
        <p>
          Alumno: <strong>{nombreCompleto(alumno)}</strong> <Boton onClick={() => setAlumno(null)}>Cambiar{' '}<span className="solo-lectores">de alumno</span></Boton>
        </p>
      ) : (
        // Enter en el buscador no manda el formulario.
        <div ref={busqueda} onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
          <BuscarAlumno soloActivos error={revisado ? 'Elegí el alumno.' : null} alElegir={setAlumno} sinTexto={null} />
        </div>
      )}
      <Campo etiqueta="Fecha del pedido" error={revisado ? errorDeFecha : null}>
        {(c) => <input {...c} ref={campoDeFecha} type="date" max={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} />}
      </Campo>
      <Campo etiqueta="Importe ($)" error={revisado && !importe ? 'Escribí un importe mayor que cero, por ejemplo 18.000.' : null}>
        {(c) => <input {...c} inputMode="decimal" autoComplete="off" maxLength={16} value={escrito} onChange={(e) => setEscrito(e.target.value)} />}
      </Campo>
      <Campo etiqueta="Descripción" ayuda="Opcional. Por ejemplo, camiseta talle 10.">
        {(c) => <input {...c} autoComplete="off" maxLength={200} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />}
      </Campo>
    </DialogoDeConfirmacion>
  );
}
