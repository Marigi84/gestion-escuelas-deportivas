import { afterEach, describe, expect, it, vi } from 'vitest';
import { direccionDeLaApi } from './url.ts';

describe('direccionDeLaApi', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('sin VITE_API_URL es la misma dirección de la aplicación (desarrollo y pruebas)', () => {
    vi.stubEnv('VITE_API_URL', '');
    expect(direccionDeLaApi()).toBe(window.location.origin);
  });

  it('publicada, llama a la API en su subdominio', () => {
    vi.stubEnv('VITE_API_URL', 'https://api.sportgestor.com.ar/');
    expect(direccionDeLaApi()).toBe('https://api.sportgestor.com.ar');
  });
});
