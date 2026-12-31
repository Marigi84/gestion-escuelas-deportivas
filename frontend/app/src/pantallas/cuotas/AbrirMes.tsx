import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { ErrorDeApi } from '../../api/errores.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo, Opciones } from '../../componentes/ui/Campo.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { irAlPrimerError } from '../../componentes/useEnvio.ts';
import { formatearFecha, nombreDelMes } from '../../formato/fechas.ts';
import { formatearPesos, importeParaEditar, leerImporte } from '../../formato/importes.ts';
import { formatearPorcentaje, leerPorcentaje } from '../../formato/numeros.ts';
import { ERROR_DE_MONTO } from './Monto.tsx';
import { anticipar } from './resumen.ts';

type DatosDelMes = Esquemas['Mes'];

interface Props {
  mes: DatosDelMes;
  alAbrir: (mes: DatosDelMes) => void;
  /** El mes cambió mientras tanto: hay que volver a pedirlo. */
  alRecargar: () => void;
}

const ERROR_DE_RECARGO = 'Escribí un porcentaje mayor que 0 y hasta 100.';
const FALTA_LA_FECHA = 'Elegí la fecha.';

const leerRecargo = (texto: string): number | null => {
  const valor = leerPorcentaje(texto);
  return valor !== null && valor > 0 && valor <= 100 ? valor : null;
};

/** Los valores que propone la escuela, para confirmarlos o cambiarlos solo en este mes (RN-03, RN-05, RN-09). */
export function AbrirMes({ mes, alAbrir, alRecargar }: Props) {
  const [primero, segundo] = mes.recargos;
  const [monto, setMonto] = useState(mes.monto ? importeParaEditar(mes.monto) : '');
  const [esMontoNuevo, setEsMontoNuevo] = useState(false);
  const [vencimiento, setVencimiento] = useState(mes.fechaVencimiento ?? '');
  const [recargo1, setRecargo1] = useState(primero ? formatearPorcentaje(primero.porcentaje) : '');
  const [desde1, setDesde1] = useState<'vencer' | 'fecha'>(primero && !primero.alVencer ? 'fecha' : 'vencer');
  const [fecha1, setFecha1] = useState(primero && !primero.alVencer ? primero.fechaAplicacion : '');
  const [conSegundo, setConSegundo] = useState(segundo !== undefined);
  const [recargo2, setRecargo2] = useState(segundo ? formatearPorcentaje(segundo.porcentaje) : '');
  const [fecha2, setFecha2] = useState(segundo?.fechaAplicacion ?? '');
  const [revisado, setRevisado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [desactualizado, setDesactualizado] = useState(false);

  const nombre = nombreDelMes(mes.periodo);
  const importe = leerImporte(monto);
  const cambioElMonto = mes.monto !== null && importe !== null && importe !== mes.monto;
  const errores = {
    monto: !importe && ERROR_DE_MONTO,
    vencimiento: !vencimiento && FALTA_LA_FECHA,
    recargo1: !leerRecargo(recargo1) && ERROR_DE_RECARGO,
    fecha1: desde1 === 'fecha' && !fecha1 && FALTA_LA_FECHA,
    recargo2: conSegundo && !leerRecargo(recargo2) && ERROR_DE_RECARGO,
    fecha2: conSegundo && !fecha2 && FALTA_LA_FECHA,
  };
  const errorDe = (campo: keyof typeof errores) => (revisado && errores[campo]) || null;

  function revisar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (Object.values(errores).some(Boolean)) return irAlPrimerError(evento.currentTarget);
    setConfirmando(true);
  }

  async function abrir() {
    const recargos = [{ porcentaje: leerRecargo(recargo1) ?? 0, fechaAplicacion: desde1 === 'fecha' ? fecha1 : null }];
    if (conSegundo) recargos.push({ porcentaje: leerRecargo(recargo2) ?? 0, fechaAplicacion: fecha2 });
    const body = { monto: importe ?? '', montoPropuesto: mes.monto, esMontoNuevo: mes.monto === null || (cambioElMonto && esMontoNuevo), fechaVencimiento: vencimiento, recargos };
    try {
      alAbrir(await datosDe(api.POST('/api/v1/meses/{periodo}/apertura', { params: { path: { periodo: mes.periodo } }, body })));
    } catch (error) {
      // Lo abrió otra persona, cambió el monto de la escuela, o llegó este mismo pedido y se perdió la respuesta.
      setDesactualizado(error instanceof ErrorDeApi && error.estado === 409);
      throw error;
    }
  }

  function cerrar() {
    setConfirmando(false);
    if (desactualizado) alRecargar();
  }

  return (
    <>
      <form className="panel" onSubmit={revisar} noValidate>
        <p>Estos son los valores de la escuela. Si los cambiás acá, valen solo para {nombre}.</p>
        {mes.monto === null && <Aviso tipo="atencion">La escuela todavía no tiene un monto de cuota. El que escribas queda como el monto de la escuela desde hoy.</Aviso>}
        <Campo etiqueta="Monto de la cuota ($)" error={errorDe('monto')}>
          {(c) => <input {...c} inputMode="decimal" autoComplete="off" maxLength={16} value={monto} onChange={(e) => setMonto(e.target.value)} />}
        </Campo>
        {cambioElMonto && (
          <label className="casilla">
            <input type="checkbox" checked={esMontoNuevo} onChange={(e) => setEsMontoNuevo(e.target.checked)} />
            Es el nuevo monto de la escuela, desde hoy
          </label>
        )}
        <Campo etiqueta="Vencimiento" error={errorDe('vencimiento')}>
          {(c) => <input {...c} type="date" value={vencimiento} onChange={(e) => setVencimiento(e.target.value)} />}
        </Campo>
        <h2>Recargo por pago atrasado</h2>
        <Campo etiqueta="Recargo (%)" ayuda="Se calcula sobre lo que falta pagar de la cuota." error={errorDe('recargo1')}>
          {(c) => <input {...c} className="corto" inputMode="decimal" autoComplete="off" maxLength={6} value={recargo1} onChange={(e) => setRecargo1(e.target.value)} />}
        </Campo>
        <Opciones
          etiqueta="Desde cuándo"
          nombre="desde-recargo"
          opciones={[{ valor: 'vencer', texto: 'Al día siguiente del vencimiento' }, { valor: 'fecha', texto: 'En una fecha' }]}
          valor={desde1}
          alElegir={setDesde1}
        />
        {desde1 === 'fecha' && (
          <Campo etiqueta="Fecha del recargo" error={errorDe('fecha1')}>
            {(c) => <input {...c} type="date" value={fecha1} onChange={(e) => setFecha1(e.target.value)} />}
          </Campo>
        )}
        <label className="casilla">
          <input type="checkbox" checked={conSegundo} onChange={(e) => setConSegundo(e.target.checked)} />
          Agregar un segundo recargo más adelante
        </label>
        {conSegundo && (
          <div className="campos-a-la-par">
            <Campo etiqueta="Segundo recargo (%)" error={errorDe('recargo2')}>
              {(c) => <input {...c} className="corto" inputMode="decimal" autoComplete="off" maxLength={6} value={recargo2} onChange={(e) => setRecargo2(e.target.value)} />}
            </Campo>
            <Campo etiqueta="Fecha del segundo recargo" error={errorDe('fecha2')}>
              {(c) => <input {...c} type="date" value={fecha2} onChange={(e) => setFecha2(e.target.value)} />}
            </Campo>
          </div>
        )}
        <h2>Qué va a pasar</h2>
        <ul>
          {anticipar(mes).map((frase) => <li key={frase}>{frase}</li>)}
        </ul>
        {mes.resumen.conDescuento > 0 && <p className="pantalla__nota">El descuento por hermanos se cambia en <Link to="/configuracion/cobro">Configuración</Link>.</p>}
        <Boton type="submit" variante="principal">Abrir el mes</Boton>
      </form>
      <DialogoDeConfirmacion
        abierto={confirmando}
        titulo={`¿Abrir ${nombre}?`}
        confirmar="Sí, abrir el mes"
        cancelar="Revisar"
        variante="principal"
        textoOcupado="Abriendo el mes…"
        alConfirmar={abrir}
        alCerrar={cerrar}
      >
        <p>
          Cuota de <strong>{formatearPesos(importe ?? '0')}</strong>, con vencimiento el <strong>{vencimiento && formatearFecha(vencimiento)}</strong>.
        </p>
        <p>{anticipar(mes)[0]}</p>
      </DialogoDeConfirmacion>
    </>
  );
}
