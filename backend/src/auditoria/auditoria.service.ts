import { Injectable } from '@nestjs/common';
import type { Transaccion } from '../comun/base-de-datos.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import type { Prisma } from '../generado/prisma/client.js';

/** Quién hizo la operación y en qué escuela. Sin escuela: una operación de la plataforma, como crear una escuela. */
export interface AutorDeLaOperacion {
  usuarioId: bigint;
  escuelaId: bigint | null;
}

export interface EventoDeAuditoria {
  /** La tabla o el concepto que cambió, por ejemplo `operacion`. */
  entidad: string;
  entidadId: bigint | string;
  /** Qué se hizo, en infinitivo y con guion bajo, por ejemplo `registrar_pago`. */
  accion: string;
  /** Lo necesario para entender el cambio: valor anterior y nuevo, motivo, importes. Sin datos de salud ni credenciales. */
  detalle?: Prisma.InputJsonObject;
}

/** Nombres de datos que nunca se guardan en la auditoría (ADR-008): credenciales, enlaces y datos de salud. */
const PROHIBIDOS = /contrase|password|clave|token|enlace|hash|cookie|salud|alergia|medic/i;

function buscarProhibido(valor: unknown): string | undefined {
  if (typeof valor !== 'object' || valor === null) return undefined;
  for (const [nombre, contenido] of Object.entries(valor)) {
    if (PROHIBIDOS.test(nombre)) return nombre;
    const adentro = buscarProhibido(contenido);
    if (adentro !== undefined) return adentro;
  }
  return undefined;
}

/**
 * Registro de auditoría (#48, ADR-008, RN-39): quién hizo cada operación, cuándo, en qué escuela y qué cambió.
 *
 * Se llama con la misma transacción que la operación: si la operación se revierte, el registro también, y si el
 * registro falla, la operación no se guarda. La base solo permite insertar y leer (V7).
 */
@Injectable()
export class AuditoriaService {
  constructor(private readonly reloj: RelojDeNegocio) {}

  async registrar(tx: Transaccion, autor: AutorDeLaOperacion, evento: EventoDeAuditoria): Promise<void> {
    // Es un error de programación, no de la persona: el pedido falla con 500 y no se guarda nada.
    const prohibido = buscarProhibido(evento.detalle);
    if (prohibido !== undefined) {
      throw new Error(`El detalle de la auditoría no puede llevar "${prohibido}" (${evento.entidad}, ${evento.accion}).`);
    }
    // createMany y no create: create vuelve a leer la fila, y la seguridad por filas no deja leer los
    // registros de la plataforma, que no tienen escuela (V6).
    await tx.auditoria.createMany({
      data: [
        {
          fecha: this.reloj.ahora(),
          usuario_id: autor.usuarioId,
          escuela_id: autor.escuelaId,
          entidad: evento.entidad,
          entidad_id: evento.entidadId.toString(),
          accion: evento.accion,
          ...(evento.detalle && { detalle: evento.detalle }),
        },
      ],
    });
  }
}
