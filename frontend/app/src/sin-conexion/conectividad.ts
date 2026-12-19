// Qué pasó con el último pedido al servidor. `navigator.onLine` miente: dice `true` con Wi-Fi sin internet o con los
// datos agotados, y el evento `online` no siempre llega. Por eso el indicador "En línea / Sin conexión" también mira
// si el último pedido de la aplicación (la copia o un pago) llegó o falló por la red.
let fallo = false;
let ultimoExitoEn = 0;
const oyentes = new Set<() => void>();

/** Lo llaman la descarga de la copia y el envío de pagos: `true` si el servidor contestó, `false` si el pedido falló por la red. */
export function registrarPedido(llego: boolean, ahora: number = Date.now()): void {
  if (llego) ultimoExitoEn = ahora;
  if (fallo === !llego) return;
  fallo = !llego;
  oyentes.forEach((o) => o());
}

/** `true` si el último pedido al servidor falló por la red. */
export function ultimoPedidoFallo(): boolean {
  return fallo;
}

/** Cuándo (ms desde 1970) salió bien el último pedido, o 0 si todavía ninguno. */
export function ultimoExito(): number {
  return ultimoExitoEn;
}

export function suscribirConectividad(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

/** Solo para las pruebas. */
export function reiniciarConectividad(): void {
  fallo = false;
  ultimoExitoEn = 0;
  oyentes.forEach((o) => o());
}
