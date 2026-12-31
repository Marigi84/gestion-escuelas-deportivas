import { useState, type FormEvent } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { SoloLecturaEnSoporte } from '../../componentes/SoloLectura.tsx';
import { Aviso, Etiqueta } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { Tabla, type Columna } from '../../componentes/ui/Tabla.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha, hoyEnArgentina } from '../../formato/fechas.ts';
import { formatearPesos, leerImporte } from '../../formato/importes.ts';

type MontoDeCuota = Esquemas['MontosDeCuota']['montos'][number];

const pedirMontos = () => datosDe(api.GET('/api/v1/montos-cuota'));

const COLUMNAS: Columna<MontoDeCuota>[] = [
  { titulo: 'Rige desde', celda: (m) => formatearFecha(m.fechaDesde) },
  {
    titulo: 'Estado',
    celda: ({ estado }) => (estado === 'vigente' ? <Etiqueta tipo="ok">Vigente</Etiqueta> : <Etiqueta tipo="info">{estado === 'futuro' ? 'Próximo' : 'Anterior'}</Etiqueta>),
  },
  { titulo: 'Monto', numero: true, celda: (m) => formatearPesos(m.monto) },
];

export const ERROR_DE_MONTO = 'Escribí un importe mayor que cero, por ejemplo 30.000.';

/** El monto de la cuota: el que rige, el historial y la carga de uno nuevo (CU-09, #66). */
export function Monto() {
  const pedido = usePedido(pedirMontos);
  return (
    <section className="panel" aria-labelledby="titulo-monto">
      <h2 id="titulo-monto">Monto de la cuota</h2>
      <p className="pantalla__nota">Es el mismo para todos los alumnos y se propone al abrir cada mes. Las cuotas ya generadas no cambian.</p>
      <ContenidoDePedido pedido={pedido} cargando="Cargando el monto…" vacio={() => null}>
        {({ montos }) => <Historial inicial={montos} />}
      </ContenidoDePedido>
    </section>
  );
}

function Historial({ inicial }: { inicial: MontoDeCuota[] }) {
  const [montos, setMontos] = useState(inicial);
  const vigente = montos.find(({ estado }) => estado === 'vigente');
  return (
    <>
      {vigente ? (
        <p><span className="importe">{formatearPesos(vigente.monto)}</span> desde el {formatearFecha(vigente.fechaDesde)}</p>
      ) : (
        <Aviso tipo="atencion">La escuela no tiene un monto que rija hoy. Cargalo para poder abrir el mes.</Aviso>
      )}
      <SoloLecturaEnSoporte etiqueta="Nuevo monto">
        <NuevoMonto alGuardar={setMontos} />
      </SoloLecturaEnSoporte>
      {montos.length > 0 && <Tabla titulo="Historial" columnas={COLUMNAS} filas={montos} claveDe={(m) => m.id} />}
    </>
  );
}

function NuevoMonto({ alGuardar }: { alGuardar: (montos: MontoDeCuota[]) => void }) {
  const [monto, setMonto] = useState('');
  const [fechaDesde, setFechaDesde] = useState(hoyEnArgentina);
  const [revisado, setRevisado] = useState(false);
  const { ocupado, listo, error, enviar } = useEnvio();
  const importe = leerImporte(monto);

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (!importe || !fechaDesde) return irAlPrimerError(evento.currentTarget);
    void enviar(async () => {
      const { montos } = await datosDe(api.POST('/api/v1/montos-cuota', { body: { monto: importe, fechaDesde } }));
      alGuardar(montos);
      setMonto('');
      setRevisado(false);
    });
  }

  return (
    <form onSubmit={guardar} noValidate>
      <h3>Cargar un monto nuevo</h3>
      <div className="campos-a-la-par">
        <Campo etiqueta="Monto nuevo ($)" error={revisado && !importe ? ERROR_DE_MONTO : null}>
          {(c) => <input {...c} inputMode="decimal" autoComplete="off" maxLength={16} value={monto} onChange={(e) => setMonto(e.target.value)} />}
        </Campo>
        <Campo etiqueta="Rige desde" error={revisado && !fechaDesde ? 'Elegí la fecha.' : null}>
          {(c) => <input {...c} type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} />}
        </Campo>
      </div>
      <AvisoDeError error={error} />
      {listo && <Aviso tipo="ok">El monto nuevo quedó guardado.</Aviso>}
      <Boton type="submit" ocupado={ocupado} textoOcupado="Guardando…">Guardar monto</Boton>
    </form>
  );
}
