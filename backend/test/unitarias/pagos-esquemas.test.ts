import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { centavos } from '../../src/comun/campos.js';
import { esquemaDePago } from '../../src/pagos/pagos.esquemas.js';

const valido = (): Record<string, unknown> => ({
  operacionId: randomUUID(),
  formaPagoId: 1,
  fechaPago: '2027-03-10',
  importe: '20000.00',
  sinConexion: false,
  partes: [{ alumnoId: '3', concepto: 'cuotas', importe: '20000.00' }],
});

describe('Validación de los datos de un pago', () => {
  it('acepta un pago válido y pasa los identificadores a bigint', () => {
    const resultado = esquemaDePago.safeParse(valido());
    expect(resultado.success).toBe(true);
    expect(resultado.data?.partes[0]?.alumnoId).toBe(3n);
  });

  it.each([
    ['operacionId que no es uuid', { operacionId: '123' }],
    ['importe con más de dos decimales', { importe: '10.123' }],
    ['importe en cero', { importe: '0.00' }],
    ['importe negativo', { importe: '-5.00' }],
    ['importe como número', { importe: 20000 }],
    ['fecha con otro formato', { fechaPago: '10/03/2027' }],
    ['fecha que no existe', { fechaPago: '2027-02-30' }],
    ['sin partes', { partes: [] }],
    ['concepto desconocido', { partes: [{ alumnoId: 1, concepto: 'otro', importe: '20000.00' }] }],
    ['sinConexion que no es booleano', { sinConexion: 'no' }],
    ['cargadoEn sin zona horaria ni formato ISO', { cargadoEn: '18/12/2026 10:30' }],
  ])('rechaza %s', (_nombre, cambio) => {
    expect(esquemaDePago.safeParse({ ...valido(), ...cambio }).success).toBe(false);
  });

  it('acepta la hora del dispositivo de un pago cargado sin conexión (ADR-012)', () => {
    const datos = { ...valido(), sinConexion: true, cargadoEn: '2026-12-18T10:30:00-03:00' };
    expect(esquemaDePago.safeParse(datos).success).toBe(true);
  });

  it('pasa los importes a centavos sin errores de decimales', () => {
    expect(centavos('0.10') + centavos('0.20')).toBe(centavos('0.30'));
    expect(centavos('12500')).toBe(1250000n);
    expect(centavos('1.5')).toBe(150n);
  });
});
