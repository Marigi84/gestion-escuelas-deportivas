import { describe, expect, it } from 'vitest';
import { SESIONES_DE_EJEMPLO as S } from '../sesion/fuentes.ts';
import { destinoSiNoPuede, inicioDe } from './zonas.ts';

describe('inicioDe', () => {
  it('lleva a cada rol al inicio de su zona', () => {
    expect(inicioDe(S.admin!)).toBe('/');
    expect(inicioDe(S.tutor!)).toBe('/rojas-fc/portal');
    expect(inicioDe(S.superadmin!)).toBe('/plataforma');
  });
});

describe('destinoSiNoPuede', () => {
  it('sin sesión lleva al ingreso de cada zona', () => {
    expect(destinoSiNoPuede(null, 'admin')).toBe('/ingreso');
    expect(destinoSiNoPuede(null, 'plataforma')).toBe('/ingreso');
    expect(destinoSiNoPuede(null, 'portal', 'rojas-fc')).toBe('/rojas-fc/portal/ingreso');
  });

  it('deja pasar a cada rol solo a su zona', () => {
    expect(destinoSiNoPuede(S.admin, 'admin')).toBeNull();
    expect(destinoSiNoPuede(S.tutor, 'portal', 'rojas-fc')).toBeNull();
    expect(destinoSiNoPuede(S.superadmin, 'plataforma')).toBeNull();
  });

  it('con sesión de otro rol lleva al inicio de su propia zona', () => {
    expect(destinoSiNoPuede(S.tutor, 'admin')).toBe('/rojas-fc/portal');
    expect(destinoSiNoPuede(S.admin, 'plataforma')).toBe('/');
    expect(destinoSiNoPuede(S.superadmin, 'portal', 'rojas-fc')).toBe('/plataforma');
  });

  it('el administrador que todavía no eligió la escuela va a elegirla', () => {
    expect(destinoSiNoPuede(S['admin-sin-escuela'], 'admin')).toBe('/elegir-escuela');
    expect(inicioDe(S['admin-sin-escuela']!)).toBe('/elegir-escuela');
  });

  it('con cambio de contraseña obligatorio lleva a cambiarla, aunque falte elegir la escuela', () => {
    for (const sesion of [S.admin!, S['admin-sin-escuela']!, S.superadmin!]) {
      const obligada = { ...sesion, debeCambiarContrasena: true };
      expect(inicioDe(obligada)).toBe('/cambiar-contrasena');
      expect(destinoSiNoPuede(obligada, sesion.rol === 'admin' ? 'admin' : 'plataforma')).toBe('/cambiar-contrasena');
    }
  });

  it('en modo soporte el superadministrador usa la zona de la escuela y no la de la plataforma (RN-43)', () => {
    expect(inicioDe(S.soporte!)).toBe('/');
    expect(destinoSiNoPuede(S.soporte!, 'admin')).toBeNull();
    expect(destinoSiNoPuede(S.soporte!, 'plataforma')).toBe('/');
    expect(destinoSiNoPuede(S.superadmin!, 'admin')).toBe('/plataforma');
  });

  it('no mezcla escuelas: el tutor de otra escuela va al ingreso del portal de esta', () => {
    expect(destinoSiNoPuede(S['tutor-otra-escuela'], 'portal', 'rojas-fc')).toBe('/rojas-fc/portal/ingreso');
  });
});
