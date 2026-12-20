/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />
interface ImportMetaEnv {
  readonly VITE_USAR_BACKEND?: string;
  /** Dirección de la API publicada, por ejemplo https://api.sportgestor.com.ar. Vacía en desarrollo. */
  readonly VITE_API_URL?: string;
}
