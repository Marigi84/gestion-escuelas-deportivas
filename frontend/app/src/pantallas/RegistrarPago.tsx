import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useSesion } from '../sesion/contexto.ts';
import { cargarPago } from '../sin-conexion/bandeja.ts';
import { aCentavos, formatearPesos, sumar } from '../formato/importes.ts';
import { hoyEnArgentina } from '../formato/fechas.ts';
import type { AlumnoCopia, ParteDePago } from '../sin-conexion/tipos.ts';
import { useSinConexion } from '../sin-conexion/useSinConexion.tsx';
import { Aviso } from '../componentes/ui/Aviso.tsx';
import { Boton } from '../componentes/ui/Boton.tsx';
import { Campo } from '../componentes/ui/Campo.tsx';
import { Tabla } from '../componentes/ui/Tabla.tsx';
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
    await cargarPago(sesion.escuela.codigo, sesion.usuarioId, pago, new Date(), !enLinea);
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

      <Campo etiqueta="Buscar alumno">
        {(control) => (
          <input {...control} type="search" value={busqueda} autoComplete="off" onChange={(e) => setBusqueda(e.target.value)} />
        )}
      </Campo>
      {busqueda.trim() !== '' && (
        <ul className="lista-resultados" aria-label="Alumnos encontrados">
          {coincidencias.length === 0 && <li>No hay alumnos con ese nombre.</li>}
          {coincidencias.map((a) => (
            <li key={a.id}>
              <Boton onClick={() => elegir(a)}>
                {nombreCompleto(a)} · {a.categoria}{a.activo ? '' : ' · dado de baja'}
              </Boton>
            </li>
          ))}
        </ul>
      )}

      {alumno && (
        <form className="panel" onSubmit={(e) => void confirmar(e)} aria-label={`Cobro a ${nombreCompleto(alumno)}`}>
          <h2>{nombreCompleto(alumno)}</h2>
          {!alumno.activo && <p>Dado de baja: puede pagar lo que quedó debiendo (RN-32).</p>}
          {alumno.deuda.length === 0 ? (
            <p>No tiene deuda.</p>
          ) : (
            <Tabla
              titulo="Deuda por concepto"
              filas={alumno.deuda}
              claveDe={(d) => d.referenciaId}
              columnas={[
                { titulo: 'Concepto', celda: (d) => NOMBRE_DE_CONCEPTO[d.concepto] },
                { titulo: 'Detalle', celda: (d) => d.descripcion },
                { titulo: 'Saldo', numero: true, celda: (d) => formatearPesos(d.saldo) },
                {
                  titulo: 'Importe a cobrar',
                  numero: true,
                  celda: (d) => (
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Importe a cobrar de ${d.descripcion}`}
                      value={importes[d.referenciaId] ?? ''}
                      onChange={(e) => setImportes({ ...importes, [d.referenciaId]: e.target.value })}
                    />
                  ),
                },
              ]}
            />
          )}

          {pendientesDelAlumno.length > 0 && (
            <p>
              Pagos pendientes de envío: <strong>{formatearPesos(totalPendiente)}</strong> (<Link to="/cobros/pendientes">ver la bandeja</Link>)
            </p>
          )}

          <Campo etiqueta="Forma de pago">
            {(control) => (
              <select {...control} value={formaPagoId} onChange={(e) => setFormaPagoId(e.target.value)}>
                <option value="">Elegí una</option>
                {copia.formasPago.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nombre}
                  </option>
                ))}
              </select>
            )}
          </Campo>
          <Campo etiqueta="Fecha del pago">
            {(control) => (
              <input {...control} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            )}
          </Campo>

          <p>
            Total a cobrar:{' '}
            <strong className="importe">{formatearPesos(sumar(alumno.deuda.map((d) => importes[d.referenciaId]?.trim().replace(',', '.') ?? '')))}</strong>
          </p>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <Boton type="submit" variante="principal">
            Registrar pago
          </Boton>
        </form>
      )}
      {guardado && (
        <Aviso tipo="ok">
          {guardado} <Link to="/cobros/pendientes">Ver pagos pendientes</Link>
        </Aviso>
      )}
    </section>
  );
}
