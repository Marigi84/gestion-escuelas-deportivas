import { describe, expect, it } from 'vitest';
import { NoAutenticadoError } from '../../src/comun/errores.js';
import { contextoProvisorio } from '../../src/comun/sesion-provisoria.js';

describe('contextoProvisorio', () => {
  it.each(['local', 'prueba'] as const)('fuera de producción (%s) usa la escuela 1 y su administrador', (entorno) => {
    expect(contextoProvisorio({ entorno, urlBaseDeDatos: 'postgresql://x' })).toEqual({ escuelaId: 1n, usuarioId: 2n });
  });

  it('en producción responde que no hay sesión', () => {
    expect(() => contextoProvisorio({ entorno: 'produccion', urlBaseDeDatos: 'postgresql://x' })).toThrow(NoAutenticadoError);
  });
});
