import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useSesion } from '../sesion/contexto.ts';
import { baseLocal } from './base-local.ts';
import { listar } from './bandeja.ts';
import { borrarCopiaVencida, descargarCopia } from './copia.ts';
import { enviarBandeja, operacionEnviando, suscribirEnvio, type ResultadoEnvio } from './sincronizador.ts';
import type { CopiaEscuela, OperacionBandeja } from './tipos.ts';

/** Mientras haya pagos pendientes se intenta enviar cada 30 segundos. */
const CADA_MS = 30_000;
const SIN_PAGOS: OperacionBandeja[] = [];

export interface EstadoSinConexion {
  /** El navegador dice que hay red. No garantiza que el servidor responda. */
  enLinea: boolean;
  /** La copia guardada de la escuela activa, o `undefined` si todavía no hay (o aún se lee). */
  copia: CopiaEscuela | undefined;
  /** Cuándo se descargó la copia, en ISO. */
  actualizadaEn: string | undefined;
  /** Todos los pagos del usuario en la bandeja, en orden de carga. */
  bandeja: OperacionBandeja[];
  /** Cuántos faltan enviar o resolver (pendientes, rechazados y a confirmar). */
  pendientes: number;
  /** Id del pago que se está enviando en este momento. */
  enviando: string | null;
  /** Resultado del último intento de envío. */
  ultimoEnvio: ResultadoEnvio | null;
  /** Envía ahora, sin esperar el reintento programado. */
  enviarAhora: () => Promise<void>;
}

const Contexto = createContext<EstadoSinConexion | null>(null);

export function useSinConexion(): EstadoSinConexion {
  const estado = useContext(Contexto);
  if (!estado) throw new Error('useSinConexion se usa dentro de ProveedorSinConexion');
  return estado;
}

function useEnLinea(): boolean {
  const [enLinea, setEnLinea] = useState(() => navigator.onLine);
  useEffect(() => {
    const alternar = () => setEnLinea(navigator.onLine);
    window.addEventListener('online', alternar);
    window.addEventListener('offline', alternar);
    return () => {
      window.removeEventListener('online', alternar);
      window.removeEventListener('offline', alternar);
    };
  }, []);
  return enLinea;
}

/** Sostiene la copia, la bandeja y el envío para la zona de administración. Solo actúa con sesión de administrador. */
export function ProveedorSinConexion({ children }: { children: ReactNode }) {
  const { sesion } = useSesion();
  const usuario = sesion?.rol === 'admin' ? sesion.usuario : null;
  const escuela = sesion?.rol === 'admin' ? (sesion.escuela?.codigo ?? null) : null;
  const enLinea = useEnLinea();
  const enviando = useSyncExternalStore(suscribirEnvio, operacionEnviando);
  const [ultimoEnvio, setUltimoEnvio] = useState<ResultadoEnvio | null>(null);
  const [reintento, setReintento] = useState<{ enMs: number } | null>(null);

  const registro = useLiveQuery(() => (escuela ? baseLocal.copia.get(escuela) : undefined), [escuela]);
  const bandeja = useLiveQuery(() => (usuario ? listar(usuario) : SIN_PAGOS), [usuario]) ?? SIN_PAGOS;
  const pendientes = bandeja.filter((o) => o.estado === 'pendiente' || o.estado === 'rechazado' || o.estado === 'requiere_confirmacion').length;
  const hayParaEnviar = bandeja.some((o) => o.estado === 'pendiente');

  const enviar = useCallback(
    async (forzar: boolean) => {
      if (!usuario) return;
      const resultado = await enviarBandeja(usuario, { forzar });
      setUltimoEnvio(resultado);
      // Si se cortó, se vuelve a intentar apenas termina la espera (en vez de esperar los 30 segundos).
      setReintento(resultado.tipo === 'cortado' ? { enMs: resultado.reintentarEnMs } : null);
    },
    [usuario],
  );

  // Al abrir con conexión: borra la copia vencida, descarga la copia nueva (si falla queda la guardada) y envía.
  useEffect(() => {
    if (!usuario || !escuela) return;
    let vigente = true;
    void (async () => {
      await borrarCopiaVencida();
      if (navigator.onLine) {
        await descargarCopia(escuela).catch(() => undefined);
        if (vigente) await enviar(false);
      }
    })();
    return () => {
      vigente = false;
    };
  }, [usuario, escuela, enviar]);

  // Al volver la conexión y al volver a mirar la pestaña.
  useEffect(() => {
    if (!usuario) return;
    const alVolver = () => navigator.onLine && void enviar(false);
    const alVerse = () => document.visibilityState === 'visible' && alVolver();
    window.addEventListener('online', alVolver);
    document.addEventListener('visibilitychange', alVerse);
    return () => {
      window.removeEventListener('online', alVolver);
      document.removeEventListener('visibilitychange', alVerse);
    };
  }, [usuario, enviar]);

  // Cada 30 segundos mientras haya pagos pendientes de envío.
  useEffect(() => {
    if (!usuario || !hayParaEnviar) return;
    const id = setInterval(() => navigator.onLine && void enviar(false), CADA_MS);
    return () => clearInterval(id);
  }, [usuario, hayParaEnviar, enviar]);

  // Reintento con espera creciente después de un corte.
  useEffect(() => {
    if (!reintento) return;
    const id = setTimeout(() => navigator.onLine && void enviar(false), reintento.enMs);
    return () => clearTimeout(id);
  }, [reintento, enviar]);

  const enviarAhora = useCallback(() => enviar(true), [enviar]);

  const valor = useMemo<EstadoSinConexion>(
    () => ({ enLinea, copia: registro?.datos, actualizadaEn: registro?.actualizadaEn, bandeja, pendientes, enviando, ultimoEnvio, enviarAhora }),
    [enLinea, registro, bandeja, pendientes, enviando, ultimoEnvio, enviarAhora],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
