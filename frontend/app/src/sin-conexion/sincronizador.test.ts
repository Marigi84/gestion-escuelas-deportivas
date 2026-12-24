import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { baseLocal } from './base-local.ts';
import { cargarPago, confirmarPosibleDuplicado, corregirYReenviar, descartar, hayBloqueantes, listar } from './bandeja.ts';
import { borrarCopiaVencida, descargarCopia, leerCopia } from './copia.ts';
import { esperaDespuesDeIntentos, enviarBandeja } from './sincronizador.ts';
import { operacionRegistrada, pagoDeEjemplo, problema, respuesta, ServidorFalso, vaciarBaseLocal } from './servidor-falso.ts';

const USUARIO = 'Administración de prueba';
let servidor: ServidorFalso;

beforeEach(async () => {
  await vaciarBaseLocal();
  servidor = new ServidorFalso();
  servidor.instalar();
});
afterEach(() => vi.unstubAllGlobals());

const cargar = (importe: string, usuario = USUARIO) => cargarPago('rojas-fc', usuario, pagoDeEjemplo(importe), new Date(), true);

describe('envío de la bandeja', () => {
  it('envía de a uno y en el orden de carga, con el cuerpo que espera POST /pagos', async () => {
    const a = await cargar('1000.00');
    const b = await cargar('2000.00');
    const c = await cargar('3000.00');
    const resultado = await enviarBandeja('rojas-fc', USUARIO);
    expect(resultado).toEqual({ tipo: 'completo', enviados: 3 });
    expect(servidor.recibidos.map((r) => r.operacionId)).toEqual([a.id, b.id, c.id]);
    expect(servidor.recibidos[0]).toEqual({
      operacionId: a.id,
      formaPagoId: 1,
      fechaPago: '2026-12-18',
      importe: '1000.00',
      sinConexion: true,
      cargadoEn: a.cargadoEn,
      // Solo alumnoId, concepto e importe: el referenciaId de la deuda no sale del dispositivo.
      partes: [{ alumnoId: '101', concepto: 'cuotas', importe: '1000.00' }],
    });
    expect((await listar(USUARIO)).map((o) => o.estado)).toEqual(['confirmado', 'confirmado', 'confirmado']);
    expect(await hayBloqueantes(USUARIO)).toBe(false);
  });

  it('un pago cargado con conexión sale con sinConexion: false, salvo que su primer envío haya fallado', async () => {
    const enLinea = await cargarPago('rojas-fc', USUARIO, pagoDeEjemplo('1000.00'), new Date(), false);
    await enviarBandeja('rojas-fc', USUARIO);
    expect(servidor.recibidos[0]).toMatchObject({ operacionId: enLinea.id, sinConexion: false });

    const conCorte = await cargarPago('rojas-fc', USUARIO, pagoDeEjemplo('2000.00'), new Date(), false);
    await baseLocal.bandeja.update(conCorte.id, { intentos: 1 });
    await enviarBandeja('rojas-fc', USUARIO, { forzar: true });
    expect(servidor.recibidos[1]).toMatchObject({ operacionId: conCorte.id, sinConexion: true });
  });

  it('solo envía los pagos del usuario que inició sesión', async () => {
    await cargar('1000.00', 'Otra persona');
    const mio = await cargar('2000.00');
    await enviarBandeja('rojas-fc', USUARIO);
    expect(servidor.recibidos.map((r) => r.operacionId)).toEqual([mio.id]);
  });

  it('una sola ejecución a la vez aunque se llame dos veces juntas', async () => {
    await cargar('1000.00');
    await cargar('2000.00');
    await Promise.all([enviarBandeja('rojas-fc', USUARIO), enviarBandeja('rojas-fc', USUARIO)]);
    expect(servidor.recibidos).toHaveLength(2);
    expect(servidor.guardadas.size).toBe(2);
  });

  it('después de enviar todo vuelve a descargar la copia', async () => {
    await cargar('1000.00');
    await enviarBandeja('rojas-fc', USUARIO);
    expect(servidor.copiaDescargada).toBe(1);
    expect(await leerCopia('rojas-fc')).toBeTruthy();
  });

  it('corte a mitad: el servidor guardó pero la respuesta se perdió; el reintento usa el MISMO id y no duplica', async () => {
    const operacion = await cargar('1000.00');
    servidor.guion.push((cuerpo) => {
      servidor.guardar(cuerpo); // el servidor lo registró…
      throw new TypeError('Failed to fetch'); // …pero la respuesta nunca llegó
    });
    const primero = await enviarBandeja('rojas-fc', USUARIO);
    expect(primero).toMatchObject({ tipo: 'cortado', enviados: 0, reintentarEnMs: 2000 });
    const [pendiente] = await listar(USUARIO);
    expect(pendiente).toMatchObject({ id: operacion.id, estado: 'pendiente', intentos: 1 });

    const segundo = await enviarBandeja('rojas-fc', USUARIO, { forzar: true });
    expect(segundo).toEqual({ tipo: 'completo', enviados: 1 });
    expect(servidor.recibidos.map((r) => r.operacionId)).toEqual([operacion.id, operacion.id]);
    expect(servidor.guardadas.size).toBe(1);
    expect((await listar(USUARIO))[0].estado).toBe('confirmado');
  });

  it('respeta la espera creciente entre reintentos salvo que se fuerce', async () => {
    expect([1, 2, 3, 4, 5, 6, 7, 10].map(esperaDespuesDeIntentos)).toEqual([2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000]);
    await cargar('1000.00');
    servidor.guion.push(() => respuesta(503, {}));
    const t0 = Date.now();
    await enviarBandeja('rojas-fc', USUARIO, { ahora: () => t0 });
    expect(await enviarBandeja('rojas-fc', USUARIO, { ahora: () => t0 + 1000 })).toEqual({ tipo: 'omitido', motivo: 'en-espera' });
    expect(await enviarBandeja('rojas-fc', USUARIO, { ahora: () => t0 + 2500 })).toEqual({ tipo: 'completo', enviados: 1 });
  });

  it('un error de red en el 2.º corta el envío: el 3.º no se manda y el orden se respeta', async () => {
    const [a, b, c] = [await cargar('1000.00'), await cargar('2000.00'), await cargar('3000.00')];
    servidor.guion.push(
      (cuerpo) => servidor.guardar(cuerpo),
      () => {
        throw new TypeError('Failed to fetch');
      },
    );
    const resultado = await enviarBandeja('rojas-fc', USUARIO);
    expect(resultado).toMatchObject({ tipo: 'cortado', enviados: 1 });
    expect(servidor.recibidos.map((r) => r.operacionId)).toEqual([a.id, b.id]);
    expect((await listar(USUARIO)).map((o) => o.estado)).toEqual(['confirmado', 'pendiente', 'pendiente']);
    expect(await hayBloqueantes(USUARIO)).toBe(true);
    // Al reintentar, el 2.º y el 3.º salen en orden.
    await enviarBandeja('rojas-fc', USUARIO, { forzar: true });
    expect(servidor.recibidos.map((r) => r.operacionId)).toEqual([a.id, b.id, b.id, c.id]);
  });

  it('un 5xx también corta y deja el pago pendiente', async () => {
    await cargar('1000.00');
    await cargar('2000.00');
    servidor.guion.push(() => respuesta(500, {}));
    expect(await enviarBandeja('rojas-fc', USUARIO)).toMatchObject({ tipo: 'cortado', enviados: 0 });
    expect(servidor.recibidos).toHaveLength(1);
  });

  it('el tiempo máximo corta el envío (15 s en la aplicación; acá 20 ms)', async () => {
    await cargar('1000.00');
    vi.mocked(fetch).mockImplementationOnce(
      (_url, init) => new Promise((_ok, no) => (init as RequestInit).signal?.addEventListener('abort', () => no(new DOMException('abortado', 'AbortError')))),
    );
    expect(await enviarBandeja('rojas-fc', USUARIO, { tiempoMaximoMs: 20 })).toMatchObject({ tipo: 'cortado' });
    expect((await listar(USUARIO))[0]).toMatchObject({ estado: 'pendiente', intentos: 1 });
  });

  it('401: corta, avisa que la sesión venció y deja el pago pendiente', async () => {
    await cargar('1000.00');
    await cargar('2000.00');
    servidor.guion.push(() => problema(401, 'Sesión vencida', 'SESION'));
    expect(await enviarBandeja('rojas-fc', USUARIO)).toEqual({ tipo: 'sesion-vencida', enviados: 0 });
    expect(servidor.recibidos).toHaveLength(1);
    expect((await listar(USUARIO)).map((o) => o.estado)).toEqual(['pendiente', 'pendiente']);
  });

  it('en espera: si el servidor lo registró para revisión sale como "en espera"', async () => {
    await cargar('1000.00');
    servidor.guion.push((cuerpo) => respuesta(201, operacionRegistrada(cuerpo, 'en_espera')));
    await enviarBandeja('rojas-fc', USUARIO);
    const [o] = await listar(USUARIO);
    expect(o.estado).toBe('en_espera');
    expect(await hayBloqueantes(USUARIO)).toBe(false);
  });
});

describe('rechazos y posibles duplicados', () => {
  it('422: queda rechazado con el motivo y el código, y sigue en la bandeja tras recargar', async () => {
    const operacion = await cargar('1000.00');
    const segunda = await cargar('2000.00');
    servidor.guion.push(() => problema(422, 'La forma de pago no está habilitada en la escuela.', 'RN-11'));
    await enviarBandeja('rojas-fc', USUARIO);

    baseLocal.close(); // equivale a cerrar y volver a abrir la aplicación
    await baseLocal.open();
    const [rechazado, siguiente] = await listar(USUARIO);
    expect(rechazado).toMatchObject({ id: operacion.id, estado: 'rechazado', motivo: 'La forma de pago no está habilitada en la escuela.', codigo: 'RN-11' });
    // Un rechazo no frena a los que siguen: cada pago se confirma o rechaza por separado.
    expect(siguiente).toMatchObject({ id: segunda.id, estado: 'confirmado' });
    expect(await hayBloqueantes(USUARIO)).toBe(true);
  });

  it('corregir y reenviar crea una operación nueva (uuid nuevo, al final) y quita la rechazada', async () => {
    const mala = await cargar('1000.00');
    servidor.guion.push(() => problema(422, 'Forma de pago deshabilitada', 'RN-11'));
    await enviarBandeja('rojas-fc', USUARIO);
    const otra = await cargar('5000.00');

    const nueva = await corregirYReenviar(mala.id, { ...pagoDeEjemplo('1000.00'), formaPagoId: 2 });
    expect(nueva.id).not.toBe(mala.id);
    expect(nueva.orden).toBeGreaterThan(otra.orden);
    const bandeja = await listar(USUARIO);
    expect(bandeja.map((o) => o.id)).toEqual([otra.id, nueva.id]);
    await enviarBandeja('rojas-fc', USUARIO);
    expect(servidor.recibidos.at(-1)).toMatchObject({ operacionId: nueva.id, formaPagoId: 2 });
  });

  it('solo se corrige un rechazado', async () => {
    const o = await cargar('1000.00');
    await expect(corregirYReenviar(o.id, pagoDeEjemplo())).rejects.toThrow();
  });

  it('409: requiere confirmación y, al confirmar, reenvía con confirmarPosibleDuplicado: true y el mismo id', async () => {
    const operacion = await cargar('1000.00');
    servidor.guion.push(() => problema(409, 'Parece repetido: mismo alumno, importe y fecha', 'RN-12'));
    await enviarBandeja('rojas-fc', USUARIO);
    expect((await listar(USUARIO))[0]).toMatchObject({ estado: 'requiere_confirmacion', codigo: 'RN-12' });
    expect(await hayBloqueantes(USUARIO)).toBe(true);
    // No se reenvía solo mientras espera la decisión del administrador.
    await enviarBandeja('rojas-fc', USUARIO);
    expect(servidor.recibidos).toHaveLength(1);

    await confirmarPosibleDuplicado(operacion.id);
    await enviarBandeja('rojas-fc', USUARIO);
    expect(servidor.recibidos[1]).toMatchObject({ operacionId: operacion.id, confirmarPosibleDuplicado: true });
    expect((await listar(USUARIO))[0].estado).toBe('confirmado');
  });
});

describe('otras respuestas del contrato de POST /pagos', () => {
  it('409 que no es RN-12 (el uuid ya lo usó otra escuela) queda rechazado con su motivo, no a confirmar', async () => {
    await cargar('1000.00');
    servidor.guion.push(() => respuesta(409, { type: 'about:blank', title: 'Conflicto', status: 409, detail: 'El identificador de la operación ya fue usado.' }, 'application/problem+json'));
    await enviarBandeja('rojas-fc', USUARIO);
    const [o] = await listar(USUARIO);
    expect(o).toMatchObject({ estado: 'rechazado', motivo: 'El identificador de la operación ya fue usado.' });
    expect(o.codigo).toBeUndefined();
    expect(await hayBloqueantes(USUARIO)).toBe(true);
  });

  it('404 (alumno inexistente) y 400 (cuerpo inválido) quedan rechazados con su motivo y no se reintentan', async () => {
    await cargar('1000.00');
    await cargar('2000.00');
    servidor.guion.push(
      () => problema(404, 'Alguno de los alumnos no existe.'),
      () => problema(400, 'partes.0.importe: El importe tiene que ser mayor que cero.'),
    );
    expect(await enviarBandeja('rojas-fc', USUARIO)).toEqual({ tipo: 'completo', enviados: 2 });
    const [a, b] = await listar(USUARIO);
    expect(a).toMatchObject({ estado: 'rechazado', motivo: 'Alguno de los alumnos no existe.' });
    expect(b).toMatchObject({ estado: 'rechazado', motivo: 'partes.0.importe: El importe tiene que ser mayor que cero.' });
    await enviarBandeja('rojas-fc', USUARIO, { forzar: true });
    expect(servidor.recibidos).toHaveLength(2);
  });

  it('200 con repetida: true (el servidor ya la tenía) se confirma igual que un 201', async () => {
    const operacion = await cargar('1000.00');
    servidor.guardar({ operacionId: operacion.id, ...pagoDeEjemplo('1000.00') });
    await enviarBandeja('rojas-fc', USUARIO);
    expect(servidor.recibidos).toHaveLength(1);
    expect((await listar(USUARIO))[0]).toMatchObject({ estado: 'confirmado', respuesta: { repetida: true } });
  });
});

describe('descartar y bloqueantes', () => {
  it('se descarta lo pendiente, rechazado o a confirmar; no lo confirmado', async () => {
    const a = await cargar('1000.00');
    await descartar(a.id);
    expect(await listar(USUARIO)).toEqual([]);

    const b = await cargar('2000.00');
    await enviarBandeja('rojas-fc', USUARIO);
    await expect(descartar(b.id)).rejects.toThrow();
    expect(await listar(USUARIO)).toHaveLength(1);
  });

  it('solo envía los de la escuela activa: los de otra esperan a que se pase a esa', async () => {
    await cargarPago('club-vecino', USUARIO, pagoDeEjemplo());
    expect(await enviarBandeja('rojas-fc', USUARIO)).toEqual({ tipo: 'completo', enviados: 0 });
    expect((await listar(USUARIO, 'club-vecino')).map((o) => o.estado)).toEqual(['pendiente']);
    expect(await listar(USUARIO, 'rojas-fc')).toEqual([]);
  });

  it('hayBloqueantes: pendientes, rechazados y a confirmar bloquean; confirmados y en espera no; es por usuario', async () => {
    expect(await hayBloqueantes(USUARIO)).toBe(false);
    await cargar('1000.00');
    expect(await hayBloqueantes(USUARIO)).toBe(true);
    expect(await hayBloqueantes('Otra persona')).toBe(false);
    await enviarBandeja('rojas-fc', USUARIO);
    expect(await hayBloqueantes(USUARIO)).toBe(false);
  });

  it('conserva solo los últimos 10 confirmados', async () => {
    for (let i = 0; i < 12; i++) await cargar(`${i + 1}00.00`);
    await enviarBandeja('rojas-fc', USUARIO);
    expect(await listar(USUARIO)).toHaveLength(10);
  });
});

describe('copia de la escuela', () => {
  it('la copia de más de 7 días se borra y la bandeja no', async () => {
    await cargar('1000.00');
    const hace8Dias = new Date('2026-12-10T12:00:00Z');
    await descargarCopia('rojas-fc', hace8Dias);
    expect(await borrarCopiaVencida(new Date('2026-12-18T12:00:00Z'))).toBe(1);
    expect(await leerCopia('rojas-fc')).toBeUndefined();
    expect(await listar(USUARIO)).toHaveLength(1);
  });

  it('la copia de 6 días se conserva', async () => {
    await descargarCopia('rojas-fc', new Date('2026-12-12T12:00:00Z'));
    expect(await borrarCopiaVencida(new Date('2026-12-18T12:00:00Z'))).toBe(0);
    expect((await leerCopia('rojas-fc'))?.actualizadaEn).toBe('2026-12-12T12:00:00.000Z');
  });

  it('si la descarga falla, queda la copia anterior', async () => {
    await descargarCopia('rojas-fc', new Date('2026-12-12T12:00:00Z'));
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(descargarCopia('rojas-fc')).rejects.toThrow();
    expect(await leerCopia('rojas-fc')).toBeTruthy();
  });
});
