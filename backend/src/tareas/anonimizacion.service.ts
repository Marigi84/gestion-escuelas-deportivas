import { Injectable, Logger } from '@nestjs/common';
import { carpetaPrivada } from '../alumnos/salud.service.js';
import { ArchivosService } from '../archivos/archivos.service.js';
import { BaseDeDatos } from '../comun/base-de-datos.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';

export interface ResultadoDeAnonimizacion {
  anonimizadas: number;
  fallidas: number;
}

/** Anonimiza las escuelas dadas de baja hace 6 meses (#57, CU-25, RN-42). La tarea corre todos los días. */
@Injectable()
export class AnonimizacionService {
  private readonly registro = new Logger(AnonimizacionService.name);

  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly archivos: ArchivosService,
    private readonly reloj: RelojDeNegocio,
  ) {}

  /**
   * Primero los archivos y después la base, que es la que sabe que hay algo por borrar: si una escuela falla, queda
   * como estaba y se reintenta al día siguiente. No frena a las demás.
   */
  async anonimizarVencidas(): Promise<ResultadoDeAnonimizacion> {
    const vencidas = await this.baseDeDatos.$queryRaw<{ id: bigint }[]>`
      select id from escuela
      where estado = 'baja' and fecha_anonimizacion is null and fecha_baja <= ${this.reloj.hoy()}::date - interval '6 months'
      order by fecha_baja, id`;
    let fallidas = 0;
    for (const { id } of vencidas) {
      try {
        await this.archivos.borrarCarpeta(carpetaPrivada(id));
        await this.baseDeDatos.$queryRaw`select anonimizar_escuela(${id}) as alumnos`;
        this.registro.log(`Escuela ${id}: anonimizada.`);
      } catch (error) {
        fallidas += 1;
        this.registro.error(`Escuela ${id}: no se pudo anonimizar. ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return { anonimizadas: vencidas.length - fallidas, fallidas };
  }
}
