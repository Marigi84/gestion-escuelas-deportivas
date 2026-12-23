import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { mensajeConCodigo } from '../api/errores.ts';
import { confirmarPosibleDuplicado, corregirYReenviar, descartar } from '../sin-conexion/bandeja.ts';
import { formatearFecha, formatearFechaHora } from '../formato/fechas.ts';
import { aCentavos, formatearPesos, sumar } from '../formato/importes.ts';
import type { CopiaEscuela, OperacionBandeja } from '../sin-conexion/tipos.ts';
import { useSinConexion } from '../sin-conexion/useSinConexion.tsx';
import { Aviso, Etiqueta } from '../componentes/ui/Aviso.tsx';
import { Boton } from '../componentes/ui/Boton.tsx';
import { Campo } from '../componentes/ui/Campo.tsx';
import { Dialogo } from '../componentes/ui/Dialogo.tsx';
import { NOMBRE_DE_ESTADO, TIPO_DE_ESTADO, nombreCompleto } from './etiquetas.ts';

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
        <Boton variante="principal" disabled={!puedeIntentar || enviando !== null} onClick={() => void enviarAhora()}>
          Enviar ahora
        </Boton>{' '}
        {!enLinea && <span>Sin conexión: se enviarán cuando vuelva.</span>}
        {ultimoEnvio?.tipo === 'sesion-vencida' && <span role="alert"> La sesión venció: ingresá de nuevo para enviar los pagos.</span>}
      </p>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}

      {porResolver.length === 0 ? (
        <p>No hay pagos por enviar. <Link to="/cobros/nuevo">Registrar un pago</Link></p>
      ) : (
        <ol className="bandeja" aria-label="Pagos por enviar">
          {porResolver.map((o) => (
            <li key={o.id} className="bandeja__pago" data-estado={o.estado}>
              <p className="bandeja__titulo">
                <strong>{alumnosDe(o, copia)}</strong> · {formatearPesos(o.pago.importe)}
              </p>
              <p>
                Pago del {formatearFecha(o.pago.fechaPago)} · cargado el {formatearFechaHora(o.cargadoEn)}
              </p>
              <p>
                Estado: <Etiqueta tipo={TIPO_DE_ESTADO[o.estado]}>{enviando === o.id ? 'Enviando…' : NOMBRE_DE_ESTADO[o.estado]}</Etiqueta>
              </p>
              {o.motivo && <p>Motivo: {mensajeConCodigo(o.motivo, o.codigo)}</p>}
              <div className="acciones">
                {o.estado === 'requiere_confirmacion' && (
                  <Boton onClick={() => void ejecutar(() => confirmarPosibleDuplicado(o.id), 'Pago confirmado, se envía de nuevo.')}>
                    Confirmar posible duplicado
                  </Boton>
                )}
                {o.estado === 'rechazado' && (
                  <Boton onClick={() => setParaCorregir(paraCorregir === o.id ? null : o.id)}>
                    Corregir y reenviar
                  </Boton>
                )}
                <Boton onClick={() => setParaDescartar(o)} disabled={enviando === o.id}>
                  Descartar
                </Boton>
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
  return (
    <Dialogo
      abierto={operacion !== null}
      titulo="¿Descartar este pago?"
      alCerrar={alCerrar}
      acciones={
        <>
          <Boton onClick={alCerrar} autoFocus>
            No, conservarlo
          </Boton>
          <Boton variante="peligro" onClick={() => operacion && alConfirmar(operacion)}>
            Sí, descartar
          </Boton>
        </>
      }
    >
      {operacion && (
        <p>
          Es plata que la familia ya entregó: {alumnosDe(operacion, copia)} · {formatearPesos(operacion.pago.importe)}. Si lo descartás, no se
          registra en el servidor y no se puede recuperar.
        </p>
      )}
    </Dialogo>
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
        <Campo key={p.referenciaId} etiqueta={<>Importe corregido ({alumnosDe({ ...operacion, pago: { ...operacion.pago, partes: [p] } }, copia)})</>}>
          {(control) => (
            <input
              {...control}
              type="text"
              inputMode="decimal"
              value={importes[i]}
              onChange={(e) => setImportes(importes.map((v, j) => (j === i ? e.target.value : v)))}
            />
          )}
        </Campo>
      ))}
      <Campo etiqueta="Forma de pago">
        {(control) => (
          <select {...control} value={String(formaPagoId)} onChange={(e) => setFormaPagoId(Number(e.target.value))}>
            {(copia?.formasPago ?? [{ id: operacion.pago.formaPagoId, nombre: 'Forma de pago original' }]).map((f) => (
              <option key={f.id} value={String(f.id)}>
                {f.nombre}
              </option>
            ))}
          </select>
        )}
      </Campo>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="acciones">
        <Boton type="submit" variante="principal">
          Reenviar corregido
        </Boton>
        <Boton onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
