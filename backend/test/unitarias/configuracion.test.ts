import { describe, expect, it } from 'vitest';
import { leerConfiguracion } from '../../src/comun/configuracion.js';

describe('leerConfiguracion', () => {
  it('lee una configuración completa', () => {
    const configuracion = leerConfiguracion({
      ENTORNO: 'local',
      DATABASE_URL: 'postgresql://gestion_app:clave@localhost:5432/gestion',
    });
    expect(configuracion).toEqual({
      entorno: 'local',
      urlBaseDeDatos: 'postgresql://gestion_app:clave@localhost:5432/gestion',
      origenesPermitidos: [],
    });
  });

  it('lee las direcciones permitidas separadas por comas', () => {
    const configuracion = leerConfiguracion({
      ENTORNO: 'prueba',
      DATABASE_URL: 'postgresql://x@y/z',
      ORIGENES_PERMITIDOS: 'https://app.sportgestor.com.ar, http://localhost:5173',
    });
    expect(configuracion.origenesPermitidos).toEqual(['https://app.sportgestor.com.ar', 'http://localhost:5173']);
  });

  it('rechaza una dirección permitida que no es una URL', () => {
    expect(() =>
      leerConfiguracion({ ENTORNO: 'prueba', DATABASE_URL: 'postgresql://x@y/z', ORIGENES_PERMITIDOS: 'app.sportgestor' }),
    ).toThrow(/ORIGENES_PERMITIDOS/);
  });

  it('no arranca si falta la base y dice qué falta', () => {
    expect(() => leerConfiguracion({ ENTORNO: 'local' })).toThrow(/Falta DATABASE_URL/);
  });

  it('no arranca sin entorno', () => {
    expect(() => leerConfiguracion({ DATABASE_URL: 'postgresql://x@y/z' })).toThrow(/ENTORNO/);
  });

  it('rechaza una dirección que no es de PostgreSQL', () => {
    expect(() => leerConfiguracion({ ENTORNO: 'prueba', DATABASE_URL: 'mysql://x@y/z' })).toThrow(
      /postgresql:\/\//,
    );
  });
});
