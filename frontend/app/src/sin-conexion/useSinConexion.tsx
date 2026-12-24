import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useSesion } from '../sesion/contexto.ts';
import { baseLocal } from './base-local.ts';
import { listar } from './bandeja.ts';
import { suscribirConectividad, ultimoExito, ultimoPedidoFallo } from './conectividad.ts';
import { borrarCopiaVencida, descargarCopia } from './copia.ts';
import { enviarBandeja, operacionEnviando, suscribirEnvio, type ResultadoEnvio } from './sincronizador.ts';
import type { CopiaEscuela, OperacionBandeja } from './tipos.ts';

/** Mientras haya pagos pendientes se intenta enviar cada 30 segundos si el último pedido salió bien... */
const CADA_MS = 30_000;
/** ...y cada 10 segundos si todavía no salió ninguno o el último falló. Igual se respeta la espera creciente del sincronizador. */
const CADA_SIN_EXITO_MS = 10_000;

/** `navigator.onLine` solo sirve para NO intentar cuando dice `false`: con `true` puede no haber internet. */
const navegadorSinRed = () => navigator.onLine === false;
const SIN_PAGOS: OperacionBandeja[] = [];

export interface EstadoSinConexion {
  /** Hay red: el navegador no dice que no y el último pedido al servidor (copia o pago) no falló por la red. */
  enLinea: boolean;
  /** El navegador no dice que está sin red: se puede intentar enviar, aunque `enLinea` sea `false` por un pedido fallido. */
  puedeIntentar: boolean;
  /** La copia guardada de la escuela activa, o `undefined` si todavía no hay (o aún se lee). */
  copia: CopiaEscuela | undefined;
  /** Cuándo se descargó la copia, en ISO. */
  actualizadaEn: string | undefined;
  /** Los pagos del usuario en la escuela activa, en orden de carga. */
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

function useEnLinea(): { enLinea: boolean; puedeIntentar: boolean } {
  const [navegadorEnLinea, setEnLinea] = useState(() => !navegadorSinRed());
  const fallo = useSyncExternalStore(suscribirConectividad, ultimoPedidoFallo);
  useEffect(() => {
    const alternar = () => setEnLinea(!navegadorSinRed());
    window.addEventListener('online', alternar);
    window.addEventListener('offline', alternar);
    return () => {
      window.removeEventListener('online', alternar);
      window.removeEventListener('offline', alternar);
    };
  }, []);
  return { enLinea: navegadorEnLinea && !fallo, puedeIntentar: navegadorEnLinea };
}

/** Sostiene la copia, la bandeja y el envío para la zona de administración. Solo actúa con sesión de administrador. */
/**
 * `sinServidor`: en desarrollo con la sesión simulada no hay backend, así que no se baja la copia ni se envía la
 * bandeja (evita pedidos que siempre responderían 404).
 */
export function ProveedorSinConexion({ children, sinServidor = false }: { children: ReactNode; sinServidor?: boolean }) {
  const { sesion } = useSesion();
  const escuela = sesion?.rol === 'admin' ? (sesion.escuela?.codigo ?? null) : null;
  // Los pagos quedan a nombre de quien los cargó: por su identificador, que no cambia aunque cambie su nombre.
  const usuario = sesion && escuela ? sesion.usuarioId : null;
  const { enLinea, puedeIntentar } = useEnLinea();
  const enviando = useSyncExternalStore(suscribirEnvio, operacionEnviando);
  const [ultimoEnvio, setUltimoEnvio] = useState<ResultadoEnvio | null>(null);
  const [reintento, setReintento] = useState<{ enMs: number } | null>(null);

  const registro = useLiveQuery(() => (escuela ? baseLocal.copia.get(escuela) : undefined), [escuela]);
  const bandeja = useLiveQuery(() => (usuario && escuela ? listar(usuario, escuela) : SIN_PAGOS), [usuario, escuela]) ?? SIN_PAGOS;
  const pendientes = bandeja.filter((o) => o.estado === 'pendiente' || o.estado === 'rechazado' || o.estado === 'requiere_confirmacion').length;
  const hayParaEnviar = bandeja.some((o) => o.estado === 'pendiente');

  const enviar = useCallback(
    async (forzar: boolean) => {
      if (!usuario || !escuela || sinServidor) return;
      const resultado = await enviarBandeja(escuela, usuario, { forzar });
      setUltimoEnvio(resultado);
      // Si se cortó, se vuelve a intentar apenas termina la espera (en vez de esperar los 30 segundos).
      setReintento(resultado.tipo === 'cortado' ? { enMs: resultado.reintentarEnMs } : null);
    },
    [usuario, escuela, sinServidor],
  );

  // Al abrir con conexión: borra la copia vencida, descarga la copia nueva (si falla queda la guardada) y envía.
  useEffect(() => {
    if (!usuario || !escuela || sinServidor) return;
    let vigente = true;
    void (async () => {
      await borrarCopiaVencida();
      if (!navegadorSinRed()) {
        await descargarCopia(escuela).catch(() => undefined);
        if (vigente) await enviar(false);
      }
    })();
    return () => {
      vigente = false;
    };
  }, [usuario, escuela, enviar, sinServidor]);

  // Al volver la conexión y al volver a mirar la pestaña.
  useEffect(() => {
    if (!usuario) return;
    const alVolver = () => !navegadorSinRed() && void enviar(false);
    const alVerse = () => document.visibilityState === 'visible' && alVolver();
    // Al volver la red también se baja la copia: sirve de prueba de que el servidor responde (el indicador vuelve a "En línea").
    const alConectar = () => {
      if (!escuela || sinServidor || navegadorSinRed()) return;
      void descargarCopia(escuela).catch(() => undefined).then(() => enviar(false));
    };
    window.addEventListener('online', alConectar);
    document.addEventListener('visibilitychange', alVerse);
    return () => {
      window.removeEventListener('online', alConectar);
      document.removeEventListener('visibilitychange', alVerse);
    };
  }, [usuario, escuela, enviar, sinServidor]);

  // Mientras haya pagos pendientes de envío: cada 30 segundos si el último pedido salió bien y cada 10 si no. No depende de
  // `navigator.onLine`: si la red no anda, el pedido falla sin romper nada y el sincronizador alarga la espera.
  useEffect(() => {
    if (!usuario || !hayParaEnviar) return;
    const id = setInterval(() => {
      if (navegadorSinRed()) return;
      const huboExitoReciente = !ultimoPedidoFallo() && Date.now() - ultimoExito() < CADA_MS;
      if (huboExitoReciente) return;
      void enviar(false);
    }, CADA_SIN_EXITO_MS);
    return () => clearInterval(id);
  }, [usuario, hayParaEnviar, enviar]);

  // Reintento con espera creciente después de un corte.
  useEffect(() => {
    if (!reintento) return;
    const id = setTimeout(() => !navegadorSinRed() && void enviar(false), reintento.enMs);
    return () => clearTimeout(id);
  }, [reintento, enviar]);

  const enviarAhora = useCallback(() => enviar(true), [enviar]);

  const valor = useMemo<EstadoSinConexion>(
    () => ({ enLinea, puedeIntentar, copia: registro?.datos, actualizadaEn: registro?.actualizadaEn, bandeja, pendientes, enviando, ultimoEnvio, enviarAhora }),
    [enLinea, puedeIntentar, registro, bandeja, pendientes, enviando, ultimoEnvio, enviarAhora],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
