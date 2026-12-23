/**
 * Dirección de la API, sin la ruta.
 *
 * Publicada, la aplicación (app.sportgestor.com.ar) llama a la API en su propio subdominio
 * (api.sportgestor.com.ar), que se fija al compilar con VITE_API_URL. Sin esa variable (desarrollo y
 * pruebas) es la misma de la aplicación, y la atiende el servidor de Vite o su proxy.
 */
export function direccionDeLaApi(): string {
  return (import.meta.env.VITE_API_URL || window.location.origin).replace(/\/$/, '');
}
