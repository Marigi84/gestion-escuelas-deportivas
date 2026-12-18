import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { confirmarPosibleDuplicado, corregirYReenviar, descartar } from '../sin-conexion/bandeja.ts';
import { formatearFecha, formatearFechaHora } from '../sin-conexion/fechas.ts';
import { aCentavos, formatearPesos, sumar } from '../sin-conexion/importes.ts';
import type { CopiaEscuela, OperacionBandeja } from '../sin-conexion/tipos.ts';
import { useSinConexion } from '../sin-conexion/useSinConexion.tsx';
import { NOMBRE_DE_ESTADO, nombreCompleto } from './etiquetas.ts';

function alumnosDe(operacion: OperacionBandeja, copia: CopiaEscuela | undefined): string {
  const ids = [...new Set(operacion.pago.partes.map((p) => p.alumnoId))];
  return ids.map((id) => copia?.alumnos.find((a) => a.id === id)).map((a, i) => (a ? nombreCompleto(a) : `Alumno ${ids[i]}`)).join(' · ');
}

/** P-15 · Pagos pendientes de envío: la bandeja de salida, en orden de carga (ADR-012). Versión provisoria de #39. */
export function PagosPendientes() {
  const { bandeja, copia, enviando, enviarAhora, enLinea, puedeIntentar, ultimoEnvio } = useSinConexion();
  const [paraDescartar, setParaDescartar] = useState<OperacionBandeja | null>(null);
  const [paraCorregir, setParaCorregir] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const porResolver = bandeja.filter((o) => o.estado === 'pendiente' || o.estado === 'rechazado' || o.estado === 'requiere_confirmacion');
  const resueltos = bandeja.filter((o) => o.estado === 'confirmado' || o.estado === 'en_espera').reverse();

  async function reenviarYa() {
    if (puedeIntentar) await enviarAhora();
  }

  async function ejecutar(accion: () => Promise<unknown>, mensaje: string) {
    try {
      await accion();
      setAviso(mensaje);
      await reenviarYa();
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo completar la acción.');
    }
  }

  return (
    <section className="pantalla">
      <h1>Pagos pendientes de envío</h1>
      <p className="pantalla__nota">Los pagos se envían de a uno, en el orden en que se cargaron.</p>
      <p>
        <button type="button" className="boton boton--principal" disabled={!puedeIntentar || enviando !== null} onClick={() => void enviarAhora()}>
          Enviar ahora
        </button>{' '}
        {!enLinea && <span>Sin conexión: se enviarán cuando vuelva.</span>}
        {ultimoEnvio?.tipo === 'sesion-vencida' && <span role="alert"> La sesión venció: ingresá de nuevo para enviar los pagos.</span>}
      </p>
      {aviso && (
        <p className="aviso aviso--ok" role="status">
          {aviso}
        </p>
      )}

      {porResolver.length === 0 ? (
        <p>No hay pagos por enviar. <Link to="/cobros/nuevo">Registrar un pago</Link></p>
      ) : (
        <ol className="bandeja" aria-label="Pagos por enviar">
          {porResolver.map((o) => (
            <li key={o.id} className={`bandeja__pago bandeja__pago--${o.estado}`} data-estado={o.estado}>
              <p className="bandeja__titulo">
                <strong>{alumnosDe(o, copia)}</strong> · {formatearPesos(o.pago.importe)}
              </p>
              <p>
                Pago del {formatearFecha(o.pago.fechaPago)} · cargado el {formatearFechaHora(o.cargadoEn)}
              </p>
              <p>
                Estado: <strong>{enviando === o.id ? 'Enviando…' : NOMBRE_DE_ESTADO[o.estado]}</strong>
              </p>
              {o.motivo && (
                <p>
                  Motivo: {o.motivo}
                  {o.codigo ? ` (${o.codigo})` : ''}
                </p>
              )}
              <div className="bandeja__acciones">
                {o.estado === 'requiere_confirmacion' && (
                  <button type="button" className="boton" onClick={() => void ejecutar(() => confirmarPosibleDuplicado(o.id), 'Pago confirmado, se envía de nuevo.')}>
                    Confirmar posible duplicado
                  </button>
                )}
                {o.estado === 'rechazado' && (
                  <button type="button" className="boton" onClick={() => setParaCorregir(paraCorregir === o.id ? null : o.id)}>
                    Corregir y reenviar
                  </button>
                )}
                <button type="button" className="boton" onClick={() => setParaDescartar(o)} disabled={enviando === o.id}>
                  Descartar
                </button>
              </div>
              {paraCorregir === o.id && (
                <FormularioCorreccion
                  operacion={o}
                  copia={copia}
                  alCancelar={() => setParaCorregir(null)}
                  alGuardar={async (pago) => {
                    setParaCorregir(null);
                    await ejecutar(() => corregirYReenviar(o.id, pago), 'Pago corregido, se envía como uno nuevo.');
                  }}
                />
              )}
            </li>
          ))}
        </ol>
      )}

      {resueltos.length > 0 && (
        <>
          <h2>Últimos confirmados</h2>
          <ul className="bandeja bandeja--resueltos" aria-label="Últimos confirmados">
            {resueltos.map((o) => (
              <li key={o.id} data-estado={o.estado}>
                {alumnosDe(o, copia)} · {formatearPesos(o.pago.importe)} · {NOMBRE_DE_ESTADO[o.estado]}
              </li>
            ))}
          </ul>
        </>
      )}

      <DialogoDescartar
        operacion={paraDescartar}
        copia={copia}
        alCerrar={() => setParaDescartar(null)}
        alConfirmar={async (o) => {
          setParaDescartar(null);
          await ejecutar(() => descartar(o.id), 'Pago descartado.');
        }}
      />
    </section>
  );
}

function DialogoDescartar({
  operacion,
  copia,
  alCerrar,
  alConfirmar,
}: {
  operacion: OperacionBandeja | null;
  copia: CopiaEscuela | undefined;
  alCerrar: () => void;
  alConfirmar: (o: OperacionBandeja) => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (operacion && !d.open) d.showModal();
    if (!operacion && d.open) d.close();
  }, [operacion]);

  return (
    <dialog ref={dialogo} aria-labelledby="titulo-descartar" onClose={alCerrar} className="dialogo">
      {operacion && (
        <>
          <h2 id="titulo-descartar">¿Descartar este pago?</h2>
          <p>
            Es plata que la familia ya entregó: {alumnosDe(operacion, copia)} · {formatearPesos(operacion.pago.importe)}. Si lo descartás, no se
            registra en el servidor y no se puede recuperar.
          </p>
          <div className="bandeja__acciones">
            <button type="button" className="boton" onClick={alCerrar} autoFocus>
              No, conservarlo
            </button>
            <button type="button" className="boton boton--peligro" onClick={() => alConfirmar(operacion)}>
              Sí, descartar
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}

function FormularioCorreccion({
  operacion,
  copia,
  alCancelar,
  alGuardar,
}: {
  operacion: OperacionBandeja;
  copia: CopiaEscuela | undefined;
  alCancelar: () => void;
  alGuardar: (pago: OperacionBandeja['pago']) => void;
}) {
  const [formaPagoId, setFormaPagoId] = useState(operacion.pago.formaPagoId);
  const [importes, setImportes] = useState(operacion.pago.partes.map((p) => p.importe));
  const [error, setError] = useState<string | null>(null);

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    const validos = importes.every((i) => (aCentavos(i) ?? 0) > 0);
    if (!validos) return setError('Cada importe tiene que ser un número mayor que cero.');
    const partes = operacion.pago.partes.map((p, i) => ({ ...p, importe: importes[i].trim().replace(',', '.') }));
    alGuardar({ ...operacion.pago, formaPagoId, partes, importe: sumar(partes.map((p) => p.importe)) });
  }

  return (
    <form onSubmit={enviar} className="correccion" aria-label="Corregir el pago">
      {operacion.pago.partes.map((p, i) => (
        <div className="campo" key={p.referenciaId}>
          <label htmlFor={`importe-${operacion.id}-${i}`}>Importe corregido ({alumnosDe({ ...operacion, pago: { ...operacion.pago, partes: [p] } }, copia)})</label>
          <input
            id={`importe-${operacion.id}-${i}`}
            type="text"
            inputMode="decimal"
            value={importes[i]}
            onChange={(e) => setImportes(importes.map((v, j) => (j === i ? e.target.value : v)))}
          />
        </div>
      ))}
      <div className="campo">
        <label htmlFor={`forma-${operacion.id}`}>Forma de pago</label>
        <select id={`forma-${operacion.id}`} value={String(formaPagoId)} onChange={(e) => setFormaPagoId(Number(e.target.value))}>
          {(copia?.formasPago ?? [{ id: operacion.pago.formaPagoId, nombre: 'Forma de pago original' }]).map((f) => (
            <option key={f.id} value={String(f.id)}>
              {f.nombre}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p className="aviso aviso--error" role="alert">
          {error}
        </p>
      )}
      <div className="bandeja__acciones">
        <button type="submit" className="boton boton--principal">
          Reenviar corregido
        </button>
        <button type="button" className="boton" onClick={alCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
