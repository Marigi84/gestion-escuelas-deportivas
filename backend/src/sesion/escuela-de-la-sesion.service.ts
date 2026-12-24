import { Injectable } from '@nestjs/common';
import { BaseDeDatos, type ContextoDeEscuela } from '../comun/base-de-datos.js';
import type { SesionActual } from '../comun/sesion-provisoria.js';

/** Los datos de la escuela activa que la aplicación muestra en todas las pantallas (#41). */
@Injectable()
export class EscuelaDeLaSesionService {
  constructor(private readonly baseDeDatos: BaseDeDatos) {}

  leer(contexto: ContextoDeEscuela): Promise<NonNullable<SesionActual['escuela']>> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const escuela = await tx.escuela.findUniqueOrThrow({
        where: { id: contexto.escuelaId },
        select: { codigo: true, nombre: true, configuracion: { select: { color_primario: true } } },
      });
      return {
        codigo: escuela.codigo,
        nombre: escuela.nombre,
        color: escuela.configuracion?.color_primario ?? null,
        // La dirección del escudo llega con la carga del archivo (#53).
        escudo: null,
      };
    });
  }
}
