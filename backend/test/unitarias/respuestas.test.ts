import { describe, expect, it } from 'vitest';
import { ConflictoError, ReglaDeNegocioError } from '../../src/comun/errores.js';
import type { Celda } from '../../src/preinscripciones/planillas-de-google.js';
import { Respuestas } from '../../src/preinscripciones/respuestas.js';
import { respuesta, TITULOS } from '../planilla-de-prueba.js';

const leer = (filas: Celda[][], titulos: Celda[] = TITULOS, importadas: string[] = []): ReturnType<Respuestas['nuevas']> =>
  new Respuestas('planilla', [titulos, ...filas], '2026-12-31').nuevas(new Set(importadas));

describe('respuestas del formulario (#63, RN-26)', () => {
  it('lee los números y las fechas como los guarda Google, y deja nulo lo que no completaron', () => {
    const { validas, conProblemas } = leer([respuesta()]);
    expect(conProblemas).toEqual([]);
    expect(validas).toEqual([
      {
        origen: 'planilla:46387.5',
        recibidaEn: new Date('2026-12-31T12:00:00-03:00'),
        datos: {
          alumno: { dni: '55123456', nombre: 'Sofía', apellido: 'Inventada', fechaNacimiento: '2015-08-19', domicilio: 'Calle Falsa 123', escuelaAsiste: null },
          salud: { alergias: null, condicionesMedicas: null },
          tutores: [{ dni: '30123456', nombre: 'Elena', apellido: 'Inventada', parentesco: 'Madre', telefono: '1155550101', mail: null, telefonoEmergencia: null }],
        },
      },
    ]);
  });

  it('reconoce los títulos con acentos, mayúsculas, barras y aclaraciones distintas, en cualquier orden', () => {
    const titulos = [
      'Timestamp', 'DNI del/la tutor/a (sin puntos)', 'NOMBRE DEL TUTOR/A', 'Apellido del tutor', 'Parentesco del tutor con el alumno', 'Teléfono o WhatsApp del tutor',
      'Dni del alumno/a:', 'Nombre del Alumno', 'apellido del alumno ', 'Fecha de nacimiento', 'Domicilio',
    ];
    const { validas } = leer([[46387.5, 30123456, 'Elena', 'Inventada', 'Madre', '11 5555', 55123456, 'Sofía', 'Inventada', '19/8/2015', 'Calle 1']], titulos);
    expect(validas[0]?.datos).toMatchObject({ alumno: { dni: '55123456', fechaNacimiento: '2015-08-19' }, tutores: [{ dni: '30123456', telefono: '11 5555' }] });
  });

  it('suma al segundo tutor solo si completaron su sección', () => {
    const segundo = { 'Nombre del segundo tutor': 'Raúl', 'Apellido del segundo tutor': 'Inventado', 'DNI del segundo tutor': 29000111, 'Parentesco del segundo tutor': 'Padre', 'WhatsApp del segundo tutor': '11 5555' };
    expect(leer([respuesta(segundo)]).validas[0]?.datos.tutores.map(({ nombre }) => nombre)).toEqual(['Elena', 'Raúl']);
    expect(leer([respuesta({ 'Nombre del segundo tutor': 'Raúl' })]).conProblemas[0]?.problemas).toContain('DNI del segundo tutor: falta completar este dato.');
    expect(leer([respuesta({ ...segundo, 'DNI del segundo tutor': 30123456 })]).conProblemas[0]?.problemas).toEqual(['Los dos tutores tienen el mismo DNI.']);
  });

  it('dice qué fila y qué dato tiene un problema, y lee las demás', () => {
    const { validas, conProblemas } = leer([
      respuesta({ 'Marca temporal': 46387.1, 'DNI del alumno': 123, 'Domicilio del alumno': '' }),
      [],
      respuesta({ 'Marca temporal': 46387.2, 'Fecha de nacimiento del alumno': 46500, 'Mail del tutor': 'sin-arroba' }),
      respuesta({ 'Marca temporal': 46387.3, 'Fecha de nacimiento del alumno': 46500 }),
      respuesta({ 'Marca temporal': '' }),
      respuesta(),
    ]);
    expect(validas).toHaveLength(1);
    expect(conProblemas).toEqual([
      { fila: 2, alumno: 'Sofía Inventada', problemas: ['DNI del alumno: el DNI tiene 7 u 8 números.', 'Domicilio del alumno: falta completar este dato.'] },
      { fila: 4, alumno: 'Sofía Inventada', problemas: ['Mail del tutor: el mail no es válido.'] },
      { fila: 5, alumno: 'Sofía Inventada', problemas: ['Fecha de nacimiento del alumno: no puede ser posterior a hoy.'] },
      { fila: 6, alumno: 'Sofía Inventada', problemas: ['Marca temporal: falta la fecha y hora de la respuesta, que pone Google.'] },
    ]);
  });

  it('una respuesta ya importada no vuelve, aunque cambie de fila, y dos con la misma hora entran las dos', () => {
    const [primera, segunda] = [respuesta(), respuesta({ 'Marca temporal': 46388, 'Nombre del alumno': 'Bruno' })];
    expect(leer([segunda, primera], TITULOS, ['planilla:46387.5']).validas.map(({ origen }) => origen)).toEqual(['planilla:46388']);
    expect(leer([primera, primera]).validas.map(({ origen }) => origen)).toEqual(['planilla:46387.5', 'planilla:46387.5:2']);
  });

  it('avisa si la planilla está vacía o le faltan preguntas', () => {
    expect(() => leer([], [])).toThrow(ConflictoError);
    expect(() => leer([], ['Marca temporal', 'Otra cosa'])).toThrow(ReglaDeNegocioError);
    expect(() => leer([], TITULOS.filter((titulo) => titulo !== 'DNI del tutor'))).toThrow('le falta la columna “DNI del tutor”');
    expect(() => leer([], TITULOS.filter((titulo) => !/segundo|alergias|médicas|asiste|mail|emergencia|autorizo/i.test(titulo)))).not.toThrow();
  });
});
