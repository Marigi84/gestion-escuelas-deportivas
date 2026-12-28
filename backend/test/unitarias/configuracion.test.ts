import { describe, expect, it } from 'vitest';
import { leerConfiguracion } from '../../src/comun/configuracion.js';

describe('leerConfiguracion', () => {
  it('lee una configuración completa', () => {
    const configuracion = leerConfiguracion({
      ENTORNO: 'local',
      DATABASE_URL: 'postgresql://gestion_app:clave@localhost:5432/gestion',
    });
    expect(configuracion).toEqual({
      entorno: 'local',
      urlBaseDeDatos: 'postgresql://gestion_app:clave@localhost:5432/gestion',
      origenesPermitidos: [],
      registroAbierto: false,
      urlDeLaApp: 'http://localhost:5173',
    });
  });

  it('lee las direcciones permitidas separadas por comas', () => {
    const configuracion = leerConfiguracion({
      ENTORNO: 'prueba',
      DATABASE_URL: 'postgresql://x@y/z',
      URL_APP: 'https://app.sportgestor.com.ar',
      ORIGENES_PERMITIDOS: 'https://app.sportgestor.com.ar, http://localhost:5173',
    });
    expect(configuracion.origenesPermitidos).toEqual(['https://app.sportgestor.com.ar', 'http://localhost:5173']);
  });

  it('rechaza una dirección permitida que no es una URL', () => {
    expect(() =>
      leerConfiguracion({ ENTORNO: 'prueba', DATABASE_URL: 'postgresql://x@y/z', ORIGENES_PERMITIDOS: 'app.sportgestor' }),
    ).toThrow(/ORIGENES_PERMITIDOS/);
  });

  it('no arranca si falta la base y dice qué falta', () => {
    expect(() => leerConfiguracion({ ENTORNO: 'local' })).toThrow(/Falta DATABASE_URL/);
  });

  const PRODUCCION = { ENTORNO: 'produccion', DATABASE_URL: 'postgresql://x@y/z', URL_APP: 'https://app.sportgestor.com.ar' };

  it('lee la clave del correo, sin los espacios que hayan quedado al pegarla', () => {
    expect(leerConfiguracion({ ...PRODUCCION, RESEND_API_KEY: ' re_clave\n' }).correo).toEqual({
      clave: 're_clave',
      remitente: 'SportGestor <no-responder@sportgestor.com.ar>',
    });
  });

  it('en producción no arranca sin correo; en prueba sí, y no envía', () => {
    expect(() => leerConfiguracion(PRODUCCION)).toThrow(/Falta RESEND_API_KEY/);
    expect(leerConfiguracion({ ...PRODUCCION, ENTORNO: 'prueba', RESEND_API_KEY: '' }).correo).toBeUndefined();
  });

  it('fuera de desarrollo no arranca sin la dirección de la aplicación', () => {
    expect(() => leerConfiguracion({ ...PRODUCCION, URL_APP: undefined, RESEND_API_KEY: 'x' })).toThrow(/Falta URL_APP/);
  });

  it('el almacenamiento de archivos va completo o no va', () => {
    const archivos = { ARCHIVOS_ENDPOINT: 'https://s3.ejemplo.test', ARCHIVOS_DEPOSITO: 'archivos', ARCHIVOS_CLAVE_ID: 'id', ARCHIVOS_CLAVE: ' clave\n' };
    const base = { ...PRODUCCION, RESEND_API_KEY: 'x' };
    expect(leerConfiguracion({ ...base, ...archivos }).archivos).toEqual({ endpoint: 'https://s3.ejemplo.test', deposito: 'archivos', claveId: 'id', clave: 'clave' });
    expect(leerConfiguracion({ ...base, ARCHIVOS_ENDPOINT: '', ARCHIVOS_CLAVE: '' }).archivos).toBeUndefined();
    expect(() => leerConfiguracion({ ...base, ...archivos, ARCHIVOS_CLAVE: '' })).toThrow(/van las cuatro o ninguna/);
  });

  it('la clave de las tareas programadas es opcional, pero no puede ser corta', () => {
    const base = { ...PRODUCCION, RESEND_API_KEY: 'x' };
    expect(leerConfiguracion({ ...base, TAREAS_CLAVE: '' }).claveDeTareas).toBeUndefined();
    expect(leerConfiguracion({ ...base, TAREAS_CLAVE: ` ${'a'.repeat(32)}\n` }).claveDeTareas).toBe('a'.repeat(32));
    expect(() => leerConfiguracion({ ...base, TAREAS_CLAVE: 'corta' })).toThrow(/32 caracteres/);
  });

  it('la cuenta de Google es el archivo JSON completo de la clave', () => {
    const base = { ...PRODUCCION, RESEND_API_KEY: 'x' };
    const clavePrivada = '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n';
    const archivo = JSON.stringify({ type: 'service_account', client_email: 'lectura@p.iam.gserviceaccount.com', private_key: clavePrivada }, null, 2);
    expect(leerConfiguracion({ ...base, GOOGLE_CUENTA_DE_SERVICIO: archivo }).cuentaDeGoogle).toEqual({ mail: 'lectura@p.iam.gserviceaccount.com', clavePrivada });
    expect(leerConfiguracion({ ...base, GOOGLE_CUENTA_DE_SERVICIO: '' }).cuentaDeGoogle).toBeUndefined();
    for (const mala of ['lectura@p.iam.gserviceaccount.com', '{}', clavePrivada]) {
      expect(() => leerConfiguracion({ ...base, GOOGLE_CUENTA_DE_SERVICIO: mala })).toThrow(/archivo JSON completo/);
    }
  });

  it('no arranca sin entorno', () => {
    expect(() => leerConfiguracion({ DATABASE_URL: 'postgresql://x@y/z' })).toThrow(/ENTORNO/);
  });

  it('rechaza una dirección que no es de PostgreSQL', () => {
    expect(() => leerConfiguracion({ ENTORNO: 'prueba', DATABASE_URL: 'mysql://x@y/z' })).toThrow(
      /postgresql:\/\//,
    );
  });

  it('el registro de escuelas está cerrado salvo que diga si', () => {
    const base = { ENTORNO: 'local', DATABASE_URL: 'postgresql://x@y/z' };
    expect(leerConfiguracion({ ...base, REGISTRO_ABIERTO: '' }).registroAbierto).toBe(false);
    expect(leerConfiguracion({ ...base, REGISTRO_ABIERTO: 'si' }).registroAbierto).toBe(true);
    expect(() => leerConfiguracion({ ...base, REGISTRO_ABIERTO: 'true' })).toThrow(/si o no/);
  });
});
