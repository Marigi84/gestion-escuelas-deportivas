import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearSesionDelBackend } from './fuentes.ts';
import type { Sesion } from './tipos.ts';

const ADMIN: Sesion = { usuarioId: '2', usuario: 'Administración de prueba', rol: 'admin', escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC', color: '#3D982C', escudo: null }, modoSoporte: false, puedeCambiarDeEscuela: false, debeCambiarContrasena: false };
const INICIO = new Date('2026-12-18T09:00:00Z');
const horas = (h: number) => new Date(INICIO.getTime() + h * 3600_000);

function conBackend(respuesta: () => Response | Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(async () => respuesta()));
}
const ok = (sesion: Sesion) => new Response(JSON.stringify(sesion), { status: 200 });
const sinRed = () => {
  throw new TypeError('Failed to fetch');
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('sesión del backend sin conexión (ADR-011)', () => {
  it('con conexión devuelve la sesión y la guarda', async () => {
    conBackend(() => ok(ADMIN));
    expect(await crearSesionDelBackend(() => INICIO)()).toEqual(ADMIN);
    expect(localStorage.getItem('sesion-guardada')).toContain('Administración de prueba');
  });

  it('sin red y con menos de 8 horas desde el inicio, sigue con la sesión guardada', async () => {
    conBackend(() => ok(ADMIN));
    await crearSesionDelBackend(() => INICIO)();
    conBackend(sinRed);
    expect(await crearSesionDelBackend(() => horas(7.9))()).toEqual(ADMIN);
  });

  it('la hora de inicio es la de la primera vez: una nueva consulta con conexión no reinicia las 8 horas', async () => {
    conBackend(() => ok(ADMIN));
    await crearSesionDelBackend(() => INICIO)();
    await crearSesionDelBackend(() => horas(6))();
    conBackend(sinRed);
    expect(await crearSesionDelBackend(() => horas(8.1))()).toBeNull();
  });

  it('a las 8 horas se cierra y borra la sesión guardada', async () => {
    conBackend(() => ok(ADMIN));
    await crearSesionDelBackend(() => INICIO)();
    conBackend(sinRed);
    expect(await crearSesionDelBackend(() => horas(8))()).toBeNull();
    expect(localStorage.getItem('sesion-guardada')).toBeNull();
  });

  it('sin red y sin sesión guardada no hay sesión', async () => {
    conBackend(sinRed);
    expect(await crearSesionDelBackend(() => INICIO)()).toBeNull();
  });

  it('si el servidor responde 401 borra la guardada y no hay sesión', async () => {
    conBackend(() => ok(ADMIN));
    await crearSesionDelBackend(() => INICIO)();
    conBackend(() => new Response('{}', { status: 401 }));
    expect(await crearSesionDelBackend(() => horas(1))()).toBeNull();
    expect(localStorage.getItem('sesion-guardada')).toBeNull();
  });

  it('solo el administrador sigue sin conexión: un tutor no', async () => {
    const tutor: Sesion = { ...ADMIN, rol: 'tutor' };
    conBackend(() => ok(tutor));
    await crearSesionDelBackend(() => INICIO)();
    conBackend(sinRed);
    expect(await crearSesionDelBackend(() => horas(1))()).toBeNull();
  });

  it('un 500 del servidor no es una caída de red: no usa la sesión guardada', async () => {
    conBackend(() => ok(ADMIN));
    await crearSesionDelBackend(() => INICIO)();
    conBackend(() => new Response('', { status: 500 }));
    expect(await crearSesionDelBackend(() => horas(1))()).toBeNull();
  });
});
