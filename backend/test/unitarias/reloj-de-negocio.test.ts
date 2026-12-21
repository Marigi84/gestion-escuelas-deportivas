import { describe, expect, it } from 'vitest';
import { RelojDeNegocio } from '../../src/comun/reloj-de-negocio.js';

const relojEn = (momento: string): RelojDeNegocio => new RelojDeNegocio(() => new Date(momento));

describe('RelojDeNegocio', () => {
  it('a las 23:30 de Argentina todavía es el mismo día, aunque en UTC ya sea el siguiente', () => {
    expect(relojEn('2026-12-17T02:30:00Z').hoy()).toBe('2026-12-16');
  });

  it('a la medianoche de Argentina cambia el día', () => {
    expect(relojEn('2026-12-17T03:00:00Z').hoy()).toBe('2026-12-17');
  });

  it('cambia el mes en la medianoche de Argentina, no en la de UTC', () => {
    expect(relojEn('2027-01-01T02:59:59Z').hoy()).toBe('2026-12-31');
    expect(relojEn('2027-01-01T03:00:00Z').hoy()).toBe('2027-01-01');
  });

  it('devuelve el momento exacto del reloj', () => {
    expect(relojEn('2026-12-16T15:00:00Z').ahora().toISOString()).toBe('2026-12-16T15:00:00.000Z');
  });
});
