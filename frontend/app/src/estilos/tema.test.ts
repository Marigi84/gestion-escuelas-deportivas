import { describe, expect, it } from 'vitest';
import { BLANCO, COLOR_SPORTGESTOR, FONDO, MENU_ACTIVO, TEXTO, contraste, crearTema } from './tema.ts';

describe('contraste', () => {
  it('va de 1 (iguales) a 21 (blanco y negro)', () => {
    expect(contraste('#000000', '#FFFFFF')).toBeCloseTo(21);
    expect(contraste('#3D982C', '#3D982C')).toBe(1);
  });
});

describe('crearTema', () => {
  it('sobre el verde de Rojas FC el texto va en negro, y sobre un azul oscuro en blanco', () => {
    expect(crearTema('#3D982C').sobrePrincipal).toBe(TEXTO);
    expect(crearTema('#1F3FA8').sobrePrincipal).toBe(BLANCO);
  });

  it('no toca un color que ya tiene contraste suficiente', () => {
    expect(crearTema('#1F3FA8').acento).toBe('#1F3FA8');
  });

  it('sin color, o con uno mal escrito, usa el de SportGestor', () => {
    for (const color of [null, undefined, '', 'verde', '#12345']) expect(crearTema(color).principal).toBe(COLOR_SPORTGESTOR);
  });

  // Colores difíciles: muy claros, muy oscuros y grises medios.
  it.each(['#3D982C', '#1F3FA8', '#FFFFFF', '#000000', '#FFE600', '#C8102E', '#808080', '#767676', '#22B8CF', '#FF7A00', '#8D757E'])(
    'con %s todos los textos y detalles cumplen AA',
    (color) => {
      const tema = crearTema(color);
      expect(contraste(tema.sobrePrincipal, tema.principal)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(tema.acento, FONDO)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(tema.acento, BLANCO)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(tema.acentoEnMenu, MENU_ACTIVO)).toBeGreaterThanOrEqual(3);
    },
  );
});
