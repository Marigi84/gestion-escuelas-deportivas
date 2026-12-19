import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useSesion } from '../sesion/contexto.ts';
import { cargarPago } from '../sin-conexion/bandeja.ts';
import { aCentavos, formatearPesos, sumar } from '../sin-conexion/importes.ts';
import { hoyEnArgentina } from '../sin-conexion/fechas.ts';
import type { AlumnoCopia, ParteDePago } from '../sin-conexion/tipos.ts';
import { useSinConexion } from '../sin-conexion/useSinConexion.tsx';
import { NOMBRE_DE_CONCEPTO, nombreCompleto } from './etiquetas.ts';

/** Quita tildes y mayúsculas para que "perez" encuentre a "Pérez". */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/**
 * P-14 · Registrar pago (versión provisoria de la prueba de concepto de #39).
 * Con o sin conexión el pago pasa siempre por la bandeja: se guarda en el dispositivo y se envía enseguida
 * si hay conexión. La deuda que se ve es la de la copia y NO se descuenta con los pagos pendientes (RN-17).
 */
export function RegistrarPago() {
  const { sesion } = useSesion();
  const { copia, actualizadaEn, bandeja, enLinea, puedeIntentar, enviarAhora } = useSinConexion();
  const [busqueda, setBusqueda] = useState('');
  const [alumnoId, setAlumnoId] = useState<string | null>(null);
  const [importes, setImportes] = useState<Record<string, string>>({});
  const [formaPagoId, setFormaPagoId] = useState('');
  const [fecha, setFecha] = useState(hoyEnArgentina);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState<string | null>(null);

  const alumno = copia?.alumnos.find((a) => a.id === alumnoId);
  const coincidencias = useMemo(() => {
    if (!copia) return [];
    const clave = normalizar(busqueda.trim());
    if (!clave) return [];
    return copia.alumnos.filter((a) => normalizar(`${a.nombre} ${a.apellido}`).includes(clave) || normalizar(`${a.apellido} ${a.nombre}`).includes(clave));
  }, [copia, busqueda]);

  if (!copia) {
    return (
      <section>
        <h1>Registrar pago</h1>
        <p role="status">Sin copia de la escuela. Conectate a internet para descargarla y poder cobrar.</p>
      </section>
    );
  }

  const pendientesDelAlumno = alumno
    ? bandeja.filter((o) => (o.estado === 'pendiente' || o.estado === 'requiere_confirmacion') && o.pago.partes.some((p) => p.alumnoId === alumno.id))
    : [];
  const totalPendiente = sumar(pendientesDelAlumno.flatMap((o) => o.pago.partes.filter((p) => p.alumnoId === alumno?.id).map((p) => p.importe)));

  function elegir(a: AlumnoCopia) {
    setAlumnoId(a.id);
    setImportes({});
    setError(null);
    setGuardado(null);
    setBusqueda('');
  }

  async function confirmar(evento: FormEvent) {
    evento.preventDefault();
    if (!alumno || !sesion?.escuela) return;
    setGuardado(null);
    const partes: ParteDePago[] = [];
    for (const deuda of alumno.deuda) {
      const texto = (importes[deuda.referenciaId] ?? '').trim();
      if (texto === '') continue;
      const centavos = aCentavos(texto);
      if (centavos === null || centavos <= 0) {
        setError(`El importe de "${deuda.descripcion}" no es válido. Escribilo con números, por ejemplo 12500,50.`);
        return;
      }
      partes.push({ alumnoId: alumno.id, concepto: deuda.concepto, referenciaId: deuda.referenciaId, importe: texto.replace(',', '.') });
    }
    if (partes.length === 0) return setError('Cargá el importe de al menos un concepto.');
    if (!formaPagoId) return setError('Elegí la forma de pago.');
    if (!fecha) return setError('Indicá la fecha del pago.');
    setError(null);

    const pago = { formaPagoId: Number(formaPagoId), fechaPago: fecha, importe: sumar(partes.map((p) => p.importe)), partes };
    await cargarPago(sesion.escuela.codigo, sesion.usuario, pago, new Date(), !enLinea);
    setImportes({});
    setGuardado(`Pago de ${formatearPesos(pago.importe)} guardado en la bandeja.${enLinea ? '' : ' Se enviará cuando vuelva la conexión.'}`);
    if (puedeIntentar) void enviarAhora();
  }

  return (
    <section className="pantalla">
      <h1>Registrar pago</h1>
      <p className="pantalla__nota">
        {actualizadaEn ? 'La deuda es la de la última actualización de la copia y no descuenta los pagos pendientes de envío.' : ''}
      </p>

      <div className="campo">
        <label htmlFor="busqueda">Buscar alumno</label>
        <input id="busqueda" type="search" value={busqueda} autoComplete="off" onChange={(e) => setBusqueda(e.target.value)} />
      </div>
      {busqueda.trim() !== '' && (
        <ul className="lista-resultados" aria-label="Alumnos encontrados">
          {coincidencias.length === 0 && <li>No hay alumnos con ese nombre.</li>}
          {coincidencias.map((a) => (
            <li key={a.id}>
              <button type="button" className="boton" onClick={() => elegir(a)}>
                {nombreCompleto(a)} · {a.categoria}{a.activo ? '' : ' · dado de baja'}
              </button>
            </li>
          ))}
        </ul>
      )}

      {alumno && (
        <form onSubmit={(e) => void confirmar(e)} aria-label={`Cobro a ${nombreCompleto(alumno)}`}>
          <h2>{nombreCompleto(alumno)}</h2>
          {!alumno.activo && <p>Dado de baja: puede pagar lo que quedó debiendo (RN-32).</p>}
          {alumno.deuda.length === 0 ? (
            <p>No tiene deuda.</p>
          ) : (
            <table className="tabla">
              <caption>Deuda por concepto</caption>
              <thead>
                <tr>
                  <th scope="col">Concepto</th>
                  <th scope="col">Detalle</th>
                  <th scope="col">Saldo</th>
                  <th scope="col">Importe a cobrar</th>
                </tr>
              </thead>
              <tbody>
                {alumno.deuda.map((d) => (
                  <tr key={d.referenciaId}>
                    <td>{NOMBRE_DE_CONCEPTO[d.concepto]}</td>
                    <td>{d.descripcion}</td>
                    <td>{formatearPesos(d.saldo)}</td>
                    <td>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Importe a cobrar de ${d.descripcion}`}
                        value={importes[d.referenciaId] ?? ''}
                        onChange={(e) => setImportes({ ...importes, [d.referenciaId]: e.target.value })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {pendientesDelAlumno.length > 0 && (
            <p>
              Pagos pendientes de envío: <strong>{formatearPesos(totalPendiente)}</strong> (<Link to="/cobros/pendientes">ver la bandeja</Link>)
            </p>
          )}

          <div className="campo">
            <label htmlFor="forma-pago">Forma de pago</label>
            <select id="forma-pago" value={formaPagoId} onChange={(e) => setFormaPagoId(e.target.value)}>
              <option value="">Elegí una</option>
              {copia.formasPago.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="fecha-pago">Fecha del pago</label>
            <input id="fecha-pago" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </div>

          <p>
            Total a cobrar:{' '}
            <strong>{formatearPesos(sumar(alumno.deuda.map((d) => importes[d.referenciaId]?.trim().replace(',', '.') ?? '')))}</strong>
          </p>
          {error && (
            <p className="aviso aviso--error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="boton boton--principal">
            Registrar pago
          </button>
        </form>
      )}
      {guardado && (
        <p className="aviso aviso--ok" role="status">
          {guardado} <Link to="/cobros/pendientes">Ver pagos pendientes</Link>
        </p>
      )}
    </section>
  );
}
