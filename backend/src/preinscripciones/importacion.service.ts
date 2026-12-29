import { Injectable } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { ConflictoError, esRepetido } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { PlanillasDeGoogle } from './planillas-de-google.js';
import type { Importacion, Planilla } from './preinscripciones.esquemas.js';
import { Respuestas } from './respuestas.js';

const enlaceDe = (planillaId: string): string => `https://docs.google.com/spreadsheets/d/${planillaId}`;

/** La planilla del formulario de cada escuela y la importación de sus respuestas (#63, RN-25, ADR-002). */
@Injectable()
export class ImportacionService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly planillas: PlanillasDeGoogle,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
  ) {}

  async planilla(contexto: ContextoDeEscuela): Promise<Planilla> {
    const id = await this.baseDeDatos.enEscuela(contexto, (tx) => this.planillaDe(tx, contexto.escuelaId));
    return { enlace: id && enlaceDe(id), cuenta: this.planillas.cuenta };
  }

  /** Antes de guardarla comprueba que se pueda leer y que tenga las preguntas, para que el problema se vea ahora y no al importar. */
  async conectar(contexto: ContextoDeEscuela, enlace: string): Promise<Planilla> {
    const id = /\/d\/([\w-]+)/.exec(enlace)?.[1] ?? '';
    await this.leer(id);
    await this.baseDeDatos
      .enEscuela(contexto, async (tx) => {
        if ((await this.planillaDe(tx, contexto.escuelaId)) === id) return;
        await tx.configuracion.update({ where: { escuela_id: contexto.escuelaId }, data: { planilla_id: id }, select: { escuela_id: true } });
        await this.registrar(tx, contexto, 'conectar_planilla');
      })
      .catch((error: unknown) => {
        // Todas las escuelas comparten con la misma cuenta: una planilla es de una sola (V15).
        if (esRepetido(error)) throw new ConflictoError('Esa planilla ya la usa otra escuela. Cada escuela necesita la suya.');
        throw error;
      });
    return this.planilla(contexto);
  }

  /** Cada respuesta entra una sola vez, aunque dos personas importen al mismo tiempo: la base no admite el origen repetido. */
  async importar(contexto: ContextoDeEscuela): Promise<Importacion> {
    const id = await this.baseDeDatos.enEscuela(contexto, (tx) => this.planillaDe(tx, contexto.escuelaId));
    if (!id) throw new ConflictoError('Primero conectá la planilla con las respuestas del formulario.');
    const respuestas = await this.leer(id);
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const yaImportadas = await tx.preinscripcion.findMany({
        where: { escuela_id: contexto.escuelaId, origen_fila: { in: respuestas.origenes } },
        select: { origen_fila: true },
      });
      const { validas, conProblemas } = respuestas.nuevas(new Set(yaImportadas.flatMap(({ origen_fila }) => origen_fila ?? [])));
      const { count: importadas } = await tx.preinscripcion.createMany({
        data: validas.map(({ origen, recibidaEn, datos }) => ({
          escuela_id: contexto.escuelaId, estado: 'pendiente', recibida_en: recibidaEn, dni_alumno: datos.alumno.dni, datos, origen_fila: origen,
        })),
        skipDuplicates: true,
      });
      if (importadas > 0) await this.registrar(tx, contexto, 'importar_preinscripciones', { importadas });
      return { importadas, conProblemas };
    });
  }

  private async leer(planillaId: string): Promise<Respuestas> {
    return new Respuestas(planillaId, await this.planillas.leer(planillaId), this.reloj.hoy());
  }

  private async planillaDe(tx: Transaccion, escuelaId: bigint): Promise<string | null> {
    return (await tx.configuracion.findUnique({ where: { escuela_id: escuelaId }, select: { planilla_id: true } }))?.planilla_id ?? null;
  }

  private registrar(tx: Transaccion, contexto: ContextoDeEscuela, accion: string, detalle?: { importadas: number }): Promise<void> {
    return this.auditoria.registrar(tx, contexto, { entidad: 'escuela', entidadId: contexto.escuelaId, accion, ...(detalle && { detalle }) });
  }
}
