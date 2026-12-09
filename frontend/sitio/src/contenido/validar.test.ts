import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { validarContenido } from './validar';

describe('validarContenido', () => {
  it('acepta el contenido de cada escuela del repositorio', () => {
    const carpeta = path.resolve(import.meta.dirname, '../../escuelas');
    for (const codigo of fs.readdirSync(carpeta)) {
      const datos = parse(fs.readFileSync(path.join(carpeta, codigo, 'contenido.yaml'), 'utf8'));
      expect(validarContenido(datos), codigo).toEqual([]);
    }
  });

  it('explica qué falta y qué está mal', () => {
    const errores = validarContenido({ escuela: { nombre: 'X', codigo: 'Con Mayúsculas' }, tema: { colorPrincipal: 'verde' }, contacto: { whatsapp: '123' } });
    expect(errores).toEqual(
      expect.arrayContaining([
        expect.stringContaining('escuela.codigo'),
        'Falta "tema.escudo".',
        expect.stringContaining('tema.colorPrincipal'),
        'Falta "portada.titulo.linea1".',
        expect.stringContaining('contacto.whatsapp'),
      ]),
    );
  });
});
