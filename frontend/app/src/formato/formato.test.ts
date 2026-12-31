import { describe, expect, it } from 'vitest';
import { conMayuscula, formatearFecha, formatearFechaHora, hoyEnArgentina, nombreDelMes } from './fechas.ts';
import { aCentavos, deCentavos, formatearPesos, importeParaEditar, leerImporte, sumar } from './importes.ts';
import { formatearDni, leerDni } from './numeros.ts';

describe('importes', () => {
  it('convierte a centavos sin errores de punto flotante', () => {
    expect(aCentavos('0.10')).toBe(10);
    expect(aCentavos('12500')).toBe(1250000);
    expect(aCentavos('12500,5')).toBe(1250050);
    expect(aCentavos('1.234')).toBeNull();
    expect(aCentavos('abc')).toBeNull();
    expect(aCentavos('-5')).toBeNull();
  });

  it('suma 0,10 + 0,20 y da 0,30 exacto', () => {
    expect(sumar(['0.10', '0.20'])).toBe('0.30');
    expect(deCentavos(5)).toBe('0.05');
  });

  it('lee un importe con o sin puntos de miles, y lo deja listo para corregir', () => {
    expect(['30000', '30.000', '30.000,50', ' 1.234.567 ', '30000.5'].map(leerImporte)).toEqual(['30000.00', '30000.00', '30000.50', '1234567.00', '30000.50']);
    expect(['', '0', '0,00', '-5', '30.00.0', '3.0000', '30,555', 'abc'].map(leerImporte)).toEqual(Array(8).fill(null));
    expect(['30000.00', '30000.50'].map(importeParaEditar)).toEqual(['30000', '30000,50']);
  });

  it('formatea como $ 12.500,00', () => {
    expect(formatearPesos('12500')).toBe('$ 12.500,00');
    expect(formatearPesos('1234567.5')).toBe('$ 1.234.567,50');
    expect(formatearPesos('0')).toBe('$ 0,00');
    expect(formatearPesos('-500.00')).toBe('-$ 500,00');
  });
});

describe('fechas de Argentina', () => {
  it('muestra la hora de Buenos Aires', () => {
    expect(formatearFechaHora('2026-12-19T00:30:00Z')).toBe('18/12/2026 21:30');
    expect(formatearFecha('2026-12-18')).toBe('18/12/2026');
  });

  it('nombra los meses', () => {
    expect(nombreDelMes('2027-04')).toBe('abril de 2027');
    expect(conMayuscula(nombreDelMes('2026-12'))).toBe('Diciembre de 2026');
  });

  it('"hoy" es el de Argentina aunque en UTC ya sea el día siguiente', () => {
    expect(hoyEnArgentina(new Date('2026-12-19T01:00:00Z'))).toBe('2026-12-18');
  });
});

describe('DNI', () => {
  it('se muestra con puntos y se lee sin ellos', () => {
    expect(['50111111', '9876543'].map(formatearDni)).toEqual(['50.111.111', '9.876.543']);
    expect(leerDni(' 20.111 111 ')).toBe('20111111');
  });
});
