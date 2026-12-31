import { Injectable } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { ConflictoError, esRepetido, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import type { MontoNuevo, Montos } from './cuotas.esquemas.js';

/** El monto de la cuota de la escuela y su historial (CU-09, RN-01, RN-02). */
@Injectable()
export class MontosService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
  ) {}

  listar(contexto: ContextoDeEscuela): Promise<Montos> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leer(tx));
  }

  /** Las cuotas ya generadas no cambian: cada una guarda su monto. */
  agregar(contexto: ContextoDeEscuela, nuevo: MontoNuevo): Promise<Montos> {
    if (nuevo.fechaDesde < `${this.reloj.hoy().slice(0, 7)}-01`) {
      throw new ReglaDeNegocioError('RN-02', 'La fecha no puede ser anterior al mes en curso: los meses que ya pasaron no cambian.');
    }
    return this.baseDeDatos
      .enEscuela(contexto, async (tx) => {
        await this.crear(tx, contexto, nuevo);
        return this.leer(tx);
      })
      .catch(avisarSiSeRepite);
  }

  /** Guarda el monto dentro de otra transacción. Quien la abre pasa los errores por `avisarSiSeRepite`. */
  async crear(tx: Transaccion, contexto: ContextoDeEscuela, { monto, fechaDesde }: MontoNuevo): Promise<void> {
    const { id } = await tx.monto_cuota.create({ data: { escuela_id: contexto.escuelaId, monto, fecha_desde: new Date(fechaDesde) }, select: { id: true } });
    await this.auditoria.registrar(tx, contexto, { entidad: 'monto_cuota', entidadId: id, accion: 'registrar_monto', detalle: { monto, fechaDesde } });
  }

  /** El que rige en esa fecha, o `null` si la escuela todavía no cargó ninguno. */
  async vigente(tx: Transaccion, fecha: string): Promise<string | null> {
    const fila = await tx.monto_cuota.findFirst({ where: { fecha_desde: { lte: new Date(fecha) } }, orderBy: { fecha_desde: 'desc' } });
    return fila?.monto.toFixed(2) ?? null;
  }

  private async leer(tx: Transaccion): Promise<Montos> {
    const hoy = this.reloj.hoy();
    const filas = await tx.monto_cuota.findMany({ orderBy: { fecha_desde: 'desc' } });
    const montos = filas.map(({ id, monto, fecha_desde }) => ({ id: id.toString(), monto: monto.toFixed(2), fechaDesde: fecha_desde.toISOString().slice(0, 10) }));
    const rige = montos.find(({ fechaDesde }) => fechaDesde <= hoy);
    return { montos: montos.map((monto) => ({ ...monto, estado: monto === rige ? 'vigente' : monto.fechaDesde > hoy ? 'futuro' : 'anterior' })) };
  }
}

export function avisarSiSeRepite(error: unknown): never {
  if (esRepetido(error)) throw new ConflictoError('Ya hay un monto que rige desde esa fecha. Elegí otra.');
  throw error;
}
