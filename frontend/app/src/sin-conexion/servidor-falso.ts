import { vi } from 'vitest';
import { baseLocal } from './base-local.ts';
import type { DatosPago } from './tipos.ts';

const TOKEN_CSRF = 'token-de-prueba';

/** Servidor simulado para las pruebas: guarda cada operación una sola vez por `operacionId` (RNF-15), con las respuestas del contrato real de POST /pagos. */
export class ServidorFalso {
  guardadas = new Map<string, Record<string, unknown>>();
  /** Cuerpos recibidos, en orden, incluidos los reenvíos. */
  recibidos: Record<string, unknown>[] = [];
  /** Respuestas programadas para los próximos pedidos a POST /pagos (la primera se usa primero). */
  guion: Array<(cuerpo: Record<string, unknown>) => Response | Promise<Response>> = [];
  copiaDescargada = 0;
  escuelasElegidas: string[] = [];
  responderCierreCon = () => new Response(null, { status: 204 });
  copia = { escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC' }, generadaEn: '2026-12-18T21:30:00-03:00', alumnos: [], formasPago: [] };

  instalar() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (pedido: Request) => {
        const url = new URL(pedido.url).pathname;
        if (url === '/api/v1/csrf') return respuesta(200, { token: TOKEN_CSRF });
        if (pedido.method !== 'GET' && pedido.headers.get('X-CSRF-Token') !== TOKEN_CSRF) return problema(403, 'Falta el token.', 'CSRF');
        if (url === '/api/v1/sesion' && pedido.method === 'DELETE') return this.responderCierreCon();
        if (url === '/api/v1/sesion' && pedido.method === 'POST') {
          this.escuelasElegidas.push(((await pedido.json()) as { escuela: string }).escuela);
          return respuesta(201, {});
        }
        if (url === '/api/v1/copia-escuela') {
          this.copiaDescargada++;
          return respuesta(200, this.copia);
        }
        if (url !== '/api/v1/pagos') return respuesta(404, {});
        const cuerpo = (await pedido.json()) as Record<string, unknown>;
        this.recibidos.push(cuerpo);
        const programada = this.guion.shift();
        if (programada) return programada(cuerpo);
        return this.guardar(cuerpo);
      }),
    );
  }

  /** Guarda la operación si no estaba y responde 201, o 200 con `repetida: true` si se reenvía el mismo `operacionId`. */
  guardar(cuerpo: Record<string, unknown>): Response {
    const id = String(cuerpo.operacionId);
    const existente = this.guardadas.get(id);
    if (existente) return respuesta(200, { ...existente, repetida: true });
    const nueva = operacionRegistrada(cuerpo);
    this.guardadas.set(id, nueva);
    return respuesta(201, nueva);
  }
}

/** La respuesta de POST /pagos: `{ repetida, operacion: { ..., estado }, pagos: [...] }`. */
export function operacionRegistrada(cuerpo: Record<string, unknown>, estado = 'confirmada'): Record<string, unknown> {
  const partes = (cuerpo.partes as { alumnoId: string; concepto: string; importe: string }[] | undefined) ?? [];
  return {
    repetida: false,
    operacion: {
      id: cuerpo.operacionId,
      formaPagoId: cuerpo.formaPagoId,
      importe: cuerpo.importe,
      fechaPago: cuerpo.fechaPago,
      registradaEn: '2026-12-18T21:30:00.000Z',
      descripcion: cuerpo.descripcion ?? null,
      sinConexion: cuerpo.sinConexion,
      estado,
    },
    pagos: partes.map((p, i) => ({ id: String(i + 1), numeroParte: i + 1, alumnoId: p.alumnoId, concepto: p.concepto, importe: p.importe, estado: 'vigente', recibo: null })),
  };
}

export function respuesta(estado: number, cuerpo: unknown, tipo = 'application/json'): Response {
  return new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': tipo } });
}

export function problema(estado: number, detail: string, codigo?: string): Response {
  return respuesta(estado, { type: 'about:blank', title: 'Error', status: estado, detail, ...(codigo ? { codigo } : {}) }, 'application/problem+json');
}

export function pagoDeEjemplo(importe = '12500.00', alumnoId = '101'): DatosPago {
  return {
    formaPagoId: 1,
    fechaPago: '2026-12-18',
    importe,
    partes: [{ alumnoId, concepto: 'cuotas', referenciaId: 'cuota-12', importe }],
  };
}

export async function vaciarBaseLocal(): Promise<void> {
  await baseLocal.bandeja.clear();
  await baseLocal.copia.clear();
}
