import { createVerify, generateKeyPairSync } from 'node:crypto';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { ConflictoError, ServicioNoDisponibleError } from '../../src/comun/errores.js';
import { PlanillasDeGoogle } from '../../src/preinscripciones/planillas-de-google.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const MAIL = 'lectura@proyecto.iam.gserviceaccount.com';
const base = { entorno: 'produccion', urlBaseDeDatos: '', urlDeLaApp: 'https://app.ejemplo.test' } as const;
const crear = (): PlanillasDeGoogle => new PlanillasDeGoogle({ ...base, cuentaDeGoogle: { mail: MAIL, clavePrivada: privateKey } });

describe('lectura de planillas de Google (#63)', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** El permiso siempre se da, salvo que se indique otra respuesta; la planilla responde lo que se le pasa. */
  const simular = (planilla: () => Response, permiso = (): Response => Response.json({ access_token: 'permiso', expires_in: 3600 })): Mock<typeof fetch> => {
    const pedir = vi.fn<typeof fetch>((direccion) => Promise.resolve(direccion === 'https://oauth2.googleapis.com/token' ? permiso() : planilla()));
    vi.stubGlobal('fetch', pedir);
    return pedir;
  };

  it('pide un permiso de solo lectura firmado y lo reutiliza', async () => {
    const pedir = simular(() => Response.json({ values: [['Marca temporal'], [46387.5]] }));
    const planillas = crear();
    expect(await planillas.leer('una-planilla')).toEqual([['Marca temporal'], [46387.5]]);
    await planillas.leer('una-planilla');
    expect(pedir).toHaveBeenCalledTimes(3);

    const [encabezado = '', cuerpo = '', firma = ''] = ((pedir.mock.calls[0]?.[1]?.body as URLSearchParams).get('assertion') ?? '').split('.');
    expect(createVerify('RSA-SHA256').update(`${encabezado}.${cuerpo}`).verify(publicKey, firma, 'base64url')).toBe(true);
    const datos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as { iat: number; exp: number };
    expect(datos).toMatchObject({ iss: MAIL, scope: 'https://www.googleapis.com/auth/spreadsheets.readonly', aud: 'https://oauth2.googleapis.com/token' });
    expect(datos.exp - datos.iat).toBe(3600);
    const [direccion, opciones] = pedir.mock.calls[1] ?? [];
    expect(direccion).toMatch(/^https:\/\/sheets\.googleapis\.com\/v4\/spreadsheets\/una-planilla\/values\/A:AZ\?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER$/);
    expect(opciones?.headers).toEqual({ Authorization: 'Bearer permiso' });
  });

  it('una planilla sin nada escrito no tiene filas', async () => {
    simular(() => Response.json({ range: 'A1:AZ1000' }));
    expect(await crear().leer('x')).toEqual([]);
  });

  it('explica cómo resolver lo que depende de la escuela', async () => {
    const error = (status: number, detalle: object = {}): (() => Response) => () => Response.json({ error: { status: 'X', ...detalle } }, { status });
    simular(error(403, { status: 'PERMISSION_DENIED' }));
    await expect(crear().leer('x')).rejects.toThrow(new ConflictoError(`No tenemos permiso para ver la planilla. En Google, compartila como lector con ${MAIL}.`));
    simular(error(404));
    await expect(crear().leer('x')).rejects.toThrow(/No encontramos esa planilla/);
    simular(error(400));
    await expect(crear().leer('x')).rejects.toThrow(/no es una planilla de Google/);
  });

  it('lo que no depende de la escuela responde 503', async () => {
    simular(() => Response.json({ error: { status: 'PERMISSION_DENIED', details: [{ reason: 'SERVICE_DISABLED' }] } }, { status: 403 }));
    await expect(crear().leer('x')).rejects.toThrow(ServicioNoDisponibleError);
    simular(() => new Response('caído', { status: 502 }));
    await expect(crear().leer('x')).rejects.toThrow(ServicioNoDisponibleError);
    simular(() => Response.json({}), () => Response.json({ error: 'invalid_grant' }, { status: 400 }));
    await expect(crear().leer('x')).rejects.toThrow(ServicioNoDisponibleError);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('', 'TimeoutError')));
    await expect(crear().leer('x')).rejects.toThrow(ServicioNoDisponibleError);
    const sinCuenta = new PlanillasDeGoogle(base);
    expect(sinCuenta.cuenta).toBeNull();
    await expect(sinCuenta.leer('x')).rejects.toThrow(/todavía no está configurada/);
  });
});
