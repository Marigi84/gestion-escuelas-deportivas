import { describe, expect, it } from 'vitest';
import { esMuyConocida } from '../../src/contrasena/contrasenas-conocidas.js';

describe('contraseñas muy conocidas (#151)', () => {
  it.each(['12345678', 'password', 'PASSWORD', 'qwertyuiop', 'iloveyou', 'mariposa', '99999999', 'Contraseña', 'contraseña123', 'Argentina2027!', 'boca1234', 'sportgestor'])(
    'rechaza %s',
    (contrasena) => expect(esMuyConocida(contrasena)).toBe(true),
  );

  it.each(['k7mvw2qz', 'otra-clave-1', 'mate lluvia tren', 'bocadillo-azul', 'club-del-sur-88', '40.123.987'])('acepta %s', (contrasena) =>
    expect(esMuyConocida(contrasena)).toBe(false),
  );
});
