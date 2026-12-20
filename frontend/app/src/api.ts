/**
 * Dirección completa de una ruta de la API.
 *
 * Publicada, la aplicación (app.sportgestor.com.ar) llama a la API en su propio subdominio
 * (api.sportgestor.com.ar), que se fija al compilar con VITE_API_URL. Sin esa variable (desarrollo y
 * pruebas) la ruta queda relativa y la atiende el servidor de Vite o su proxy.
 */
export function urlApi(ruta: `/api/${string}`): string {
  return `${(import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')}${ruta}`;
}
