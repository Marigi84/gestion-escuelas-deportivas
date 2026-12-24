import { Inject, Injectable, Logger } from '@nestjs/common';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';

export interface Mensaje {
  para: string;
  asunto: string;
  /** Un párrafo por elemento, en texto plano. */
  parrafos: readonly string[];
  /** El botón del mail. En la versión de texto plano se ve la dirección. */
  boton?: { texto: string; direccion: string };
}

const RESEND = 'https://api.resend.com/emails';
const ESPERA_MAXIMA = 10_000;
/** Dominios reservados para ejemplos (RFC 2606), como los de los datos ficticios: no existen y el mail rebotaría. */
const DOMINIO_FICTICIO = /(?:@|\.)(?:test|example|invalid|localhost|example\.(?:com|net|org))$/i;

const escapar = (texto: string): string =>
  texto.replace(/[&<>"']/g, (caracter) => `&#${caracter.charCodeAt(0)};`);

/** El mensaje en texto plano y en HTML simple, que se lee bien en cualquier programa de correo. */
export function redactar({ parrafos, boton }: Mensaje): { text: string; html: string } {
  const [primero = '', ...resto] = parrafos;
  const p = (texto: string): string => `<p style="margin:0 0 16px">${escapar(texto)}</p>`;
  const enlace = boton
    ? `<p style="margin:0 0 16px"><a href="${escapar(boton.direccion)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#14181f;color:#ffffff;text-decoration:none;font-weight:bold">${escapar(boton.texto)}</a></p>` +
      `<p style="margin:0 0 16px;font-size:14px">Si el botón no funciona, copiá esta dirección en el navegador:<br>${escapar(boton.direccion)}</p>`
    : '';
  return {
    text: [primero, ...(boton ? [`${boton.texto}: ${boton.direccion}`] : []), ...resto, 'SportGestor'].join('\n\n'),
    html:
      '<!doctype html><html lang="es-AR"><body style="margin:0;padding:24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#14181f">' +
      `<div style="max-width:520px;margin:0 auto"><p style="margin:0 0 24px;font-size:20px;font-weight:bold">SportGestor</p>${p(primero)}${enlace}${resto.map(p).join('')}</div></body></html>`,
  };
}

/**
 * Correos transaccionales con Resend (ADR-016): invitaciones y enlaces para la contraseña.
 * El registro nunca lleva la dirección ni el enlace, salvo en desarrollo, donde el mail se muestra en vez de enviarse.
 */
@Injectable()
export class CorreoService {
  private readonly registro = new Logger(CorreoService.name);

  constructor(@Inject(CONFIGURACION) private readonly configuracion: Configuracion) {}

  /** Envía el mensaje. Falla si el servicio de correo no lo acepta. */
  async enviar(mensaje: Mensaje): Promise<void> {
    const { entorno, correo } = this.configuracion;
    const { text, html } = redactar(mensaje);
    if (!correo) {
      if (entorno === 'local') this.registro.log(`Mail para ${mensaje.para}: ${mensaje.asunto}\n\n${text}`);
      else this.registro.warn('El correo no está configurado (falta RESEND_API_KEY): no se envía.');
      return;
    }
    if (DOMINIO_FICTICIO.test(mensaje.para)) {
      this.registro.log('Es una dirección ficticia: no se envía.');
      return;
    }
    const respuesta = await fetch(RESEND, {
      method: 'POST',
      headers: { Authorization: `Bearer ${correo.clave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: correo.remitente, to: [mensaje.para], subject: mensaje.asunto, text, html }),
      signal: AbortSignal.timeout(ESPERA_MAXIMA),
    });
    if (!respuesta.ok) {
      const { name = 'sin detalle' } = (await respuesta.json().catch(() => ({}))) as { name?: string };
      throw new Error(`Resend respondió ${respuesta.status} (${name}).`);
    }
  }
}
