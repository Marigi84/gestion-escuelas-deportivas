import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { CorreoService, type Mensaje, redactar } from '../../src/correo/correo.service.js';

const MENSAJE: Mensaje = {
  para: 'persona@correo-real.com.ar',
  asunto: 'Asunto',
  parrafos: ['Hola <b>a todos</b>.', 'Vence en 1 hora.'],
  boton: { texto: 'Entrar', direccion: 'https://app.ejemplo.test/x?a=1&b=2' },
};
const conCorreo = new CorreoService({
  entorno: 'produccion',
  urlBaseDeDatos: '',
  urlDeLaApp: 'https://app.ejemplo.test',
  correo: { clave: 're_clave', remitente: 'SportGestor <no-responder@sportgestor.com.ar>' },
});

describe('correo', () => {
  afterEach(() => vi.unstubAllGlobals());
  const simular = (respuesta: Response): Mock<typeof fetch> => {
    const pedir = vi.fn<typeof fetch>().mockResolvedValue(respuesta);
    vi.stubGlobal('fetch', pedir);
    return pedir;
  };

  it('envía el mensaje con Resend, en texto y en HTML', async () => {
    const pedir = simular(Response.json({ id: '1' }));
    await conCorreo.enviar(MENSAJE);
    const [direccion, opciones] = pedir.mock.calls[0] ?? [];
    expect(direccion).toBe('https://api.resend.com/emails');
    expect(opciones?.headers).toMatchObject({ Authorization: 'Bearer re_clave' });
    expect(JSON.parse(opciones?.body as string)).toEqual({
      from: 'SportGestor <no-responder@sportgestor.com.ar>',
      to: ['persona@correo-real.com.ar'],
      subject: 'Asunto',
      ...redactar(MENSAJE),
    });
  });

  it('el texto plano lleva la dirección completa y el HTML escapa lo que recibe', () => {
    const { text, html } = redactar(MENSAJE);
    expect(text).toContain('Entrar: https://app.ejemplo.test/x?a=1&b=2');
    expect(html).not.toContain('<b>');
    expect(html).toContain('href="https://app.ejemplo.test/x?a=1&#38;b=2"');
  });

  it.each(['admin@escuela-demo.test', 'a@example.com', 'a@algo.invalid'])('no envía a una dirección ficticia: %s', async (para) => {
    const pedir = simular(Response.json({}));
    await conCorreo.enviar({ ...MENSAJE, para });
    expect(pedir).not.toHaveBeenCalled();
  });

  it('si Resend lo rechaza, falla sin mostrar la dirección ni el enlace', async () => {
    simular(Response.json({ name: 'validation_error', message: 'persona@correo-real.com.ar' }, { status: 422 }));
    await expect(conCorreo.enviar(MENSAJE)).rejects.toThrow(/^Resend respondió 422 \(validation_error\)\.$/);
  });
});
