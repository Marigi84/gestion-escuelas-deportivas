import { describe, expect, it } from 'vitest';
import { controlarCondiciones, proponerCondiciones } from '../../src/cuotas/condiciones-del-mes.js';

const alVencer = { porcentaje: 10, dia: null };

describe('lo que se propone al abrir el mes (RN-05, RN-09)', () => {
  it.each([
    ['el día de la escuela', '2027-04', 10, '2027-04-01', '2027-04-10'],
    ['si es hoy, también', '2027-04', 10, '2027-04-10', '2027-04-10'],
    ['el 31 en un mes de 30: el 30', '2027-04', 31, '2027-04-01', '2027-04-30'],
    ['el 30 en febrero: el 28', '2027-02', 30, '2027-02-01', '2027-02-28'],
    ['el 30 en febrero de un año bisiesto: el 29', '2028-02', 30, '2028-02-01', '2028-02-29'],
    ['si ese día ya pasó: el último del mes', '2026-12', 10, '2026-12-11', '2026-12-31'],
  ])('vencimiento: %s', (_, periodo, diaVencimiento, hoy, esperado) => {
    expect(proponerCondiciones(periodo, { diaVencimiento, recargos: [alVencer] }, hoy).fechaVencimiento).toBe(esperado);
  });

  it('el recargo al vencer es el día siguiente, aunque caiga en el otro mes', () => {
    expect(proponerCondiciones('2026-12', { diaVencimiento: 31, recargos: [alVencer] }, '2026-12-01').recargos).toEqual([
      { porcentaje: 10, alVencer: true, fechaAplicacion: '2027-01-01' },
    ]);
  });

  it('los días fijos se pasan a fechas del mes', () => {
    expect(proponerCondiciones('2027-04', { diaVencimiento: 10, recargos: [{ porcentaje: 10, dia: 15 }, { porcentaje: 5, dia: 31 }] }, '2027-04-01').recargos).toEqual([
      { porcentaje: 10, alVencer: false, fechaAplicacion: '2027-04-15' },
      { porcentaje: 5, alVencer: false, fechaAplicacion: '2027-04-30' },
    ]);
  });

  it('si el mes se abre tarde, no propone recargos anteriores al vencimiento', () => {
    expect(proponerCondiciones('2027-04', { diaVencimiento: 10, recargos: [{ porcentaje: 10, dia: 15 }, { porcentaje: 5, dia: 20 }] }, '2027-04-25').recargos).toEqual([
      { porcentaje: 10, alVencer: true, fechaAplicacion: '2027-05-01' },
    ]);
  });

  it('lo que propone siempre se puede confirmar', () => {
    for (const diaVencimiento of [1, 10, 28, 31]) {
      for (const hoy of ['2027-02-01', '2027-02-10', '2027-02-28', '2027-04-30', '2026-12-31']) {
        for (const recargos of [[alVencer], [alVencer, { porcentaje: 5, dia: 20 }], [{ porcentaje: 5, dia: 30 }, { porcentaje: 5, dia: 31 }]]) {
          const periodo = hoy.slice(0, 7);
          const propuesta = proponerCondiciones(periodo, { diaVencimiento, recargos }, hoy);
          const pedido = { fechaVencimiento: propuesta.fechaVencimiento, recargos: propuesta.recargos.map((r) => ({ porcentaje: r.porcentaje, fechaAplicacion: r.alVencer ? null : r.fechaAplicacion })) };
          expect(controlarCondiciones(periodo, pedido, hoy)).toEqual(propuesta.recargos.map(({ porcentaje, fechaAplicacion }) => ({ porcentaje, fechaAplicacion })));
        }
      }
    }
  });
});

describe('lo que confirma el administrador', () => {
  const controlar = (fechaVencimiento: string, ...fechas: (string | null)[]): unknown =>
    controlarCondiciones('2027-04', { fechaVencimiento, recargos: fechas.map((fechaAplicacion) => ({ porcentaje: 10, fechaAplicacion })) }, '2027-04-05');

  it.each([
    ['vencimiento de ayer', ['2027-04-04', null], 'RN-05'],
    ['vencimiento dos meses después', ['2027-06-01', null], 'RN-05'],
    ['recargo el mismo día del vencimiento', ['2027-04-10', '2027-04-10'], 'RN-09'],
    ['segundo recargo sin fecha', ['2027-04-10', null, null], 'RN-09'],
    ['segundo recargo igual al primero', ['2027-04-10', null, '2027-04-11'], 'RN-09'],
    ['segundo recargo dos meses después', ['2027-04-10', null, '2027-06-01'], 'RN-09'],
  ] as const)('rechaza %s', (_, [vencimiento, ...recargos], codigo) => {
    expect(() => controlar(vencimiento, ...recargos)).toThrow(expect.objectContaining({ codigo }));
  });

  it('acepta un vencimiento del mes siguiente y su recargo al vencer', () => {
    expect(controlar('2027-05-31', null)).toEqual([{ porcentaje: 10, fechaAplicacion: '2027-06-01' }]);
    expect(controlar('2027-04-05', null, '2027-04-20')).toHaveLength(2);
  });
});
