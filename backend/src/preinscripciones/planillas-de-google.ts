import { createSign } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { CONFIGURACION, type Configuracion, type CuentaDeGoogle } from '../comun/configuracion.js';
import { ConflictoError, ServicioNoDisponibleError } from '../comun/errores.js';

const PERMISOS = 'https://oauth2.googleapis.com/token';
const PLANILLAS = 'https://sheets.googleapis.com/v4/spreadsheets';
const SOLO_LECTURA = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const ESPERA_MAXIMA = 15_000;
const NO_RESPONDE = 'No pudimos leer la planilla de Google en este momento. Probá de nuevo en unos minutos.';

/** Una celda como la guarda Google: las fechas y los números llegan como número, sin depender del idioma de la planilla. */
export type Celda = string | number | boolean;

const enBase64 = (datos: object): string => Buffer.from(JSON.stringify(datos)).toString('base64url');

/** El pedido de un permiso de una hora, firmado con la clave de la cuenta de servicio (RFC 7523). */
function firmarPedido({ mail, clavePrivada }: CuentaDeGoogle, segundos: number): string {
  const contenido = `${enBase64({ alg: 'RS256', typ: 'JWT' })}.${enBase64({ iss: mail, scope: SOLO_LECTURA, aud: PERMISOS, iat: segundos, exp: segundos + 3600 })}`;
  return `${contenido}.${createSign('RSA-SHA256').update(contenido).sign(clavePrivada, 'base64url')}`;
}

/**
 * Lee las planillas que las escuelas comparten con la cuenta de servicio de SportGestor (#63, ADR-002). El permiso es
 * solo de lectura. El registro nunca lleva el contenido ni la dirección de la planilla.
 */
@Injectable()
export class PlanillasDeGoogle {
  private readonly registro = new Logger(PlanillasDeGoogle.name);
  private permiso: { token: string; venceEn: number } | null = null;

  constructor(@Inject(CONFIGURACION) private readonly configuracion: Configuracion) {}

  /** Con quién hay que compartir la planilla. Nulo si la plataforma todavía no tiene la cuenta configurada. */
  get cuenta(): string | null {
    return this.configuracion.cuentaDeGoogle?.mail ?? null;
  }

  /** Las filas de la primera hoja, con los títulos en la primera. */
  async leer(planillaId: string): Promise<Celda[][]> {
    const { cuentaDeGoogle } = this.configuracion;
    if (!cuentaDeGoogle) throw new ServicioNoDisponibleError('La lectura de planillas de Google todavía no está configurada.');
    const token = await this.pedirPermiso(cuentaDeGoogle);
    const direccion = `${PLANILLAS}/${encodeURIComponent(planillaId)}/values/A:AZ?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`;
    const respuesta = await this.pedir(direccion, { headers: { Authorization: `Bearer ${token}` } });
    if (respuesta.ok) return ((await respuesta.json()) as { values?: Celda[][] }).values ?? [];

    const motivo = await this.motivoDe(respuesta);
    if (respuesta.status === 404) throw new ConflictoError('No encontramos esa planilla. Revisá que el enlace esté completo.');
    if (respuesta.status === 403 && motivo !== 'SERVICE_DISABLED') {
      throw new ConflictoError(`No tenemos permiso para ver la planilla. En Google, compartila como lector con ${cuentaDeGoogle.mail}.`);
    }
    if (respuesta.status === 400) throw new ConflictoError('Ese archivo no es una planilla de Google. Creala desde la pestaña Respuestas del formulario.');
    this.registro.error(`Google respondió ${respuesta.status} (${motivo}) al leer una planilla.`);
    throw new ServicioNoDisponibleError(NO_RESPONDE);
  }

  private async pedirPermiso(cuenta: CuentaDeGoogle): Promise<string> {
    if (this.permiso && this.permiso.venceEn > Date.now()) return this.permiso.token;
    const respuesta = await this.pedir(PERMISOS, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: firmarPedido(cuenta, Math.floor(Date.now() / 1000)) }),
    });
    if (!respuesta.ok) {
      this.registro.error(`Google respondió ${respuesta.status} (${await this.motivoDe(respuesta)}) al pedir permiso con la cuenta de servicio.`);
      throw new ServicioNoDisponibleError(NO_RESPONDE);
    }
    const { access_token: token, expires_in: segundos } = (await respuesta.json()) as { access_token: string; expires_in: number };
    // Un minuto antes, para que no venza en el medio de un pedido.
    this.permiso = { token, venceEn: Date.now() + (segundos - 60) * 1000 };
    return token;
  }

  private async pedir(direccion: string, opciones: RequestInit): Promise<Response> {
    try {
      return await fetch(direccion, { ...opciones, signal: AbortSignal.timeout(ESPERA_MAXIMA) });
    } catch (error) {
      this.registro.error(`Google no respondió: ${error instanceof Error ? error.name : 'sin detalle'}.`);
      throw new ServicioNoDisponibleError(NO_RESPONDE);
    }
  }

  /** El código del error, sin el mensaje, que puede traer datos de la planilla. */
  private async motivoDe(respuesta: Response): Promise<string> {
    const { error } = (await respuesta.json().catch(() => ({}))) as { error?: string | { status?: string; details?: { reason?: string }[] } };
    if (typeof error !== 'object') return error ?? 'sin detalle';
    return error.details?.find(({ reason }) => reason !== undefined)?.reason ?? error.status ?? 'sin detalle';
  }
}
