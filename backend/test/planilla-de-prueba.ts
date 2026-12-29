import type { Celda } from '../src/preinscripciones/planillas-de-google.js';

/** Los títulos del formulario, como los pide la documentación. */
export const TITULOS = [
  'Marca temporal', 'Nombre del alumno', 'Apellido del alumno', 'DNI del alumno', 'Fecha de nacimiento del alumno', 'Domicilio del alumno',
  'Escuela a la que asiste', 'Alergias', 'Condiciones médicas',
  'Nombre del tutor', 'Apellido del tutor', 'DNI del tutor', 'Parentesco del tutor', 'WhatsApp del tutor', 'Mail del tutor', 'Teléfono de emergencia',
  'Nombre del segundo tutor', 'Apellido del segundo tutor', 'DNI del segundo tutor', 'Parentesco del segundo tutor', 'WhatsApp del segundo tutor', 'Mail del segundo tutor',
  'Autorizo el uso de los datos',
];

/** Una respuesta completa. 46387.5 es el 31/12/2026 a las 12:00 y 42235, el 19/8/2015. */
const COMPLETA: Record<string, Celda> = {
  'Marca temporal': 46387.5, 'Nombre del alumno': 'Sofía', 'Apellido del alumno': 'Inventada', 'DNI del alumno': 55123456, 'Fecha de nacimiento del alumno': 42235,
  'Domicilio del alumno': 'Calle Falsa 123', 'Nombre del tutor': 'Elena', 'Apellido del tutor': 'Inventada', 'DNI del tutor': '30.123.456',
  'Parentesco del tutor': 'Madre', 'WhatsApp del tutor': 1155550101,
};

/** Una fila de la planilla: Google no manda las celdas vacías del final. */
export function respuesta(cambios: Record<string, Celda> = {}): Celda[] {
  const datos = { ...COMPLETA, ...cambios };
  const fila = TITULOS.map((titulo) => datos[titulo] ?? '');
  while (fila.at(-1) === '') fila.pop();
  return fila;
}
