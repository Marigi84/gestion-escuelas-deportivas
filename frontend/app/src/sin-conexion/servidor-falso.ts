import { vi } from 'vitest';
import { baseLocal } from './base-local.ts';
import type { DatosPago } from './tipos.ts';

/** Servidor simulado para las pruebas: guarda cada operación una sola vez por `id` (RNF-15), como el real. */
export class ServidorFalso {
  guardadas = new Map<string, Record<string, unknown>>();
  /** Cuerpos recibidos, en orden, incluidos los reenvíos. */
  recibidos: Record<string, unknown>[] = [];
  /** Respuestas programadas para los próximos pedidos a POST /pagos (la primera se usa primero). */
  guion: Array<(cuerpo: Record<string, unknown>) => Response | Promise<Response>> = [];
  copiaDescargada = 0;
  copia = { escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC' }, generadaEn: '2026-12-18T21:30:00-03:00', alumnos: [], formasPago: [] };

  instalar() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/v1/copia-escuela') {
          this.copiaDescargada++;
          return respuesta(200, this.copia);
        }
        if (url !== '/api/v1/pagos') return respuesta(404, {});
        const cuerpo = JSON.parse(String(init?.body)) as Record<string, unknown>;
        this.recibidos.push(cuerpo);
        const programada = this.guion.shift();
        if (programada) return programada(cuerpo);
        return this.guardar(cuerpo);
      }),
    );
  }

  /** Guarda la operación si no estaba y responde 201, o 200 con la existente si se reenvía el mismo `id`. */
  guardar(cuerpo: Record<string, unknown>): Response {
    const id = String(cuerpo.id);
    const existente = this.guardadas.get(id);
    if (existente) return respuesta(200, existente);
    const nueva = { id, estado: 'confirmado' };
    this.guardadas.set(id, nueva);
    return respuesta(201, nueva);
  }
}

export function respuesta(estado: number, cuerpo: unknown, tipo = 'application/json'): Response {
  return new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': tipo } });
}

export function problema(estado: number, detail: string, codigo: string): Response {
  return respuesta(estado, { type: 'about:blank', title: 'Error', status: estado, detail, codigo }, 'application/problem+json');
}

export function pagoDeEjemplo(importe = '12500.00', alumnoId = 'a-1'): DatosPago {
  return {
    formaPagoId: 'efectivo',
    fechaPago: '2026-12-18',
    importe,
    partes: [{ alumnoId, concepto: 'cuota', referenciaId: 'c-12', importe }],
  };
}

export async function vaciarBaseLocal(): Promise<void> {
  await baseLocal.bandeja.clear();
  await baseLocal.copia.clear();
}
