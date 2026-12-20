import { guardarResultado, pendientesDeEnvio } from './bandeja.ts';
import { registrarPedido } from './conectividad.ts';
import { descargarCopia } from './copia.ts';
import type { OperacionBandeja } from './tipos.ts';
import { urlApi } from '../api.ts';

/** Tiempo máximo de espera de cada envío (ADR-012). */
export const TIEMPO_MAXIMO_MS = 15_000;
const ESPERA_INICIAL_MS = 2_000;
const ESPERA_MAXIMA_MS = 60_000;

export type ResultadoEnvio =
  | { tipo: 'completo'; enviados: number }
  /** No se pudo seguir: red, tiempo agotado o error 5xx. Se reintenta con espera creciente. */
  | { tipo: 'cortado'; enviados: number; reintentarEnMs: number }
  /** La sesión del servidor venció (401/403): hay que ingresar de nuevo para enviar. */
  | { tipo: 'sesion-vencida'; enviados: number }
  /** Ya había un envío en curso (en esta u otra pestaña) o todavía no toca reintentar. */
  | { tipo: 'omitido'; motivo: 'en-curso' | 'en-espera' };

/** Espera creciente entre reintentos: 2 s, 4 s, 8 s… hasta 60 s. */
export function esperaDespuesDeIntentos(intentos: number): number {
  if (intentos <= 0) return 0;
  return Math.min(ESPERA_MAXIMA_MS, ESPERA_INICIAL_MS * 2 ** (intentos - 1));
}

// --- Estado del envío en curso, para que la pantalla muestre "Enviando…" ---
let idEnviando: string | null = null;
const oyentes = new Set<() => void>();

export function operacionEnviando(): string | null {
  return idEnviando;
}

export function suscribirEnvio(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

function marcarEnviando(id: string | null): void {
  idEnviando = id;
  oyentes.forEach((o) => o());
}

export interface OpcionesEnvio {
  /** Ignora la espera entre reintentos (el botón "Enviar ahora"). */
  forzar?: boolean;
  /** Reloj, para las pruebas. */
  ahora?: () => number;
  /** Tiempo máximo de cada envío, para las pruebas. Por defecto 15 s. */
  tiempoMaximoMs?: number;
}

// --- Una sola ejecución a la vez ---
let enCurso: Promise<ResultadoEnvio> | null = null;

/**
 * Envía los pagos pendientes del usuario DE A UNO y en el orden en que se cargaron (ADR-012).
 * - Una sola ejecución a la vez: si ya hay una en esta pestaña devuelve esa misma; si hay otra pestaña
 *   enviando (Web Locks), no hace nada.
 * - Con `forzar` ignora la espera entre reintentos (es el botón "Enviar ahora").
 */
export function enviarBandeja(usuario: string, opciones: OpcionesEnvio = {}): Promise<ResultadoEnvio> {
  if (enCurso) return enCurso;
  const ejecucion = conCerrojo(() => enviar(usuario, opciones)).finally(() => {
    enCurso = null;
    marcarEnviando(null);
  });
  enCurso = ejecucion;
  return ejecucion;
}

async function conCerrojo(tarea: () => Promise<ResultadoEnvio>): Promise<ResultadoEnvio> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    const resultado = await navigator.locks.request('sportgestor-bandeja', { ifAvailable: true }, async (cerrojo) => {
      if (!cerrojo) return null;
      return tarea();
    });
    return resultado ?? { tipo: 'omitido', motivo: 'en-curso' };
  }
  return tarea();
}

async function enviar(usuario: string, opciones: OpcionesEnvio): Promise<ResultadoEnvio> {
  const ahora = opciones.ahora ?? Date.now;
  const pendientes = await pendientesDeEnvio(usuario);
  if (pendientes.length === 0) return { tipo: 'completo', enviados: 0 };

  if (!opciones.forzar) {
    const primera = pendientes[0];
    const faltan = (primera.ultimoIntentoEn ? new Date(primera.ultimoIntentoEn).getTime() : 0) + esperaDespuesDeIntentos(primera.intentos) - ahora();
    if (faltan > 0) return { tipo: 'omitido', motivo: 'en-espera' };
  }

  let enviados = 0;
  for (const operacion of pendientes) {
    marcarEnviando(operacion.id);
    const resultado = await enviarUna(operacion, ahora, opciones.tiempoMaximoMs ?? TIEMPO_MAXIMO_MS);
    if (resultado === 'siguiente') {
      enviados++;
      continue;
    }
    if (resultado === 'sesion-vencida') return { tipo: 'sesion-vencida', enviados };
    // Se corta: los siguientes no se envían para respetar el orden de carga.
    const intentos = operacion.intentos + 1;
    return { tipo: 'cortado', enviados, reintentarEnMs: esperaDespuesDeIntentos(intentos) };
  }

  // Después de enviar todo se baja la copia de nuevo, con la deuda ya actualizada (ADR-012).
  if (enviados > 0) {
    try {
      await descargarCopia(pendientes[0].escuela);
    } catch {
      // Queda la copia anterior; se vuelve a intentar en la próxima apertura.
    }
  }
  return { tipo: 'completo', enviados };
}

interface ProblemDetails {
  detail?: string;
  title?: string;
  codigo?: string;
}

async function leerProblema(respuesta: Response): Promise<ProblemDetails> {
  try {
    return (await respuesta.json()) as ProblemDetails;
  } catch {
    return {};
  }
}

/**
 * Manda una operación con su MISMO uuid, también en los reintentos: si el servidor ya la guardó y se
 * perdió la respuesta, devuelve la existente en lugar de duplicarla (RNF-15).
 */
async function enviarUna(operacion: OperacionBandeja, ahora: () => number, tiempoMaximoMs: number): Promise<'siguiente' | 'corte' | 'sesion-vencida'> {
  const intentoEn = new Date(ahora()).toISOString();
  // El cuerpo es el de POST /api/v1/pagos (backend/src/pagos/pagos.esquemas.ts). Cada parte lleva solo
  // alumnoId, concepto e importe: el `referenciaId` de la deuda se queda en el dispositivo.
  const cuerpo = {
    operacionId: operacion.id,
    formaPagoId: operacion.pago.formaPagoId,
    fechaPago: operacion.pago.fechaPago,
    importe: operacion.pago.importe,
    descripcion: operacion.pago.descripcion,
    // Cargado sin conexión, o con conexión pero el primer envío no llegó: el servidor lo marca igual (ADR-012).
    sinConexion: operacion.sinConexion !== false || operacion.intentos > 0,
    cargadoEn: operacion.cargadoEn,
    partes: operacion.pago.partes.map(({ alumnoId, concepto, importe }) => ({ alumnoId, concepto, importe })),
    // Todavía no existe en el servidor (RN-12 no está implementada): hoy lo ignora.
    ...(operacion.confirmarPosibleDuplicado ? { confirmarPosibleDuplicado: true } : {}),
  };

  const control = new AbortController();
  const plazo = setTimeout(() => control.abort(), tiempoMaximoMs);
  let respuesta: Response;
  try {
    // TODO(#32): agregar el token CSRF de los pedidos que modifican datos (ADR-011) cuando exista el cliente de la API.
    respuesta = await fetch(urlApi('/api/v1/pagos'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'include',
      body: JSON.stringify(cuerpo),
      signal: control.signal,
    });
  } catch {
    registrarPedido(false);
    await guardarResultado(operacion.id, { intentos: operacion.intentos + 1, ultimoIntentoEn: intentoEn });
    return 'corte';
  } finally {
    clearTimeout(plazo);
  }
  registrarPedido(true);

  if (respuesta.status === 200 || respuesta.status === 201) {
    let cuerpoRespuesta: unknown;
    try {
      cuerpoRespuesta = await respuesta.json();
    } catch {
      cuerpoRespuesta = undefined;
    }
    // Misma forma con 201 (creada) y 200 (ya existía): { repetida, operacion: { estado, ... }, pagos }.
    const enEspera = (cuerpoRespuesta as { operacion?: { estado?: string } } | undefined)?.operacion?.estado === 'en_espera';
    await guardarResultado(operacion.id, {
      estado: enEspera ? 'en_espera' : 'confirmado',
      respuesta: cuerpoRespuesta,
      intentos: operacion.intentos + 1,
      ultimoIntentoEn: intentoEn,
      motivo: undefined,
      codigo: undefined,
    });
    return 'siguiente';
  }

  // 409 y 422 son las respuestas del servidor a un pago que no puede registrar. Cualquier otro 4xx (400, 404...,
  // salvo sesión, 408 y 429) también se deja como rechazado con su motivo, para no reintentarlo para siempre.
  // Solo un 409 con el código RN-12 es un posible duplicado que el administrador puede confirmar; cualquier
  // otro 409 (por ejemplo, el uuid ya lo usó otra escuela) queda rechazado.
  const rechazo = respuesta.status === 409 || respuesta.status === 422 || (respuesta.status >= 400 && respuesta.status < 500 && ![401, 403, 408, 429].includes(respuesta.status));
  if (rechazo) {
    const problema = await leerProblema(respuesta);
    await guardarResultado(operacion.id, {
      estado: respuesta.status === 409 && problema.codigo === 'RN-12' ? 'requiere_confirmacion' : 'rechazado',
      motivo: problema.detail ?? problema.title ?? 'El servidor no pudo registrar el pago',
      codigo: problema.codigo,
      intentos: operacion.intentos + 1,
      ultimoIntentoEn: intentoEn,
    });
    return 'siguiente';
  }

  if (respuesta.status === 401 || respuesta.status === 403) return 'sesion-vencida';

  // 5xx, 408, 429 u otro estado inesperado: se trata como un corte y se reintenta.
  await guardarResultado(operacion.id, { intentos: operacion.intentos + 1, ultimoIntentoEn: intentoEn });
  return 'corte';
}
