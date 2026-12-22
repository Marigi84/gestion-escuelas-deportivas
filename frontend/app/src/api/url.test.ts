import { afterEach, describe, expect, it, vi } from 'vitest';
import { urlApi } from './api.ts';

describe('urlApi', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('sin VITE_API_URL deja la ruta relativa (desarrollo y pruebas)', () => {
    vi.stubEnv('VITE_API_URL', '');
    expect(urlApi('/api/v1/sesion')).toBe('/api/v1/sesion');
  });

  it('publicada, llama a la API en su subdominio', () => {
    vi.stubEnv('VITE_API_URL', 'https://api.sportgestor.com.ar/');
    expect(urlApi('/api/v1/pagos')).toBe('https://api.sportgestor.com.ar/api/v1/pagos');
  });
});
