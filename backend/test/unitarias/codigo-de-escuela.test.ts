import { describe, expect, it } from 'vitest';
import { codigoDesdeElNombre, codigoLibre } from '../../src/registro/codigo-de-escuela.js';

describe('código de una escuela que se registra', () => {
  it.each([
    ['Club Atlético Ñandú', 'club-atletico-nandu'],
    ['  ¡Rojas F.C.! ', 'rojas-f-c'],
    ['AB', 'escuela-ab'],
    ['★★★', 'escuela'],
    ['Asociación Deportiva y Cultural de los Vecinos', 'asociacion-deportiva-y-cultural-de'],
  ])('%s → %s', (nombre, codigo) => {
    expect(codigoDesdeElNombre(nombre)).toBe(codigo);
    expect(codigoDesdeElNombre(nombre)).toMatch(/^(?=.{3,40}$)[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('agrega un número si ya está usado', () => {
    expect(codigoLibre('club', new Set(['club-2']))).toBe('club');
    expect(codigoLibre('club', new Set(['club', 'club-2']))).toBe('club-3');
  });
});
