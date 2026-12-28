import { Injectable } from '@nestjs/common';
import { AltasYBajasService } from '../alumnos/altas-y-bajas.service.js';
import { FamiliaService } from '../alumnos/familia.service.js';
import { SaludDelAlumnoService } from '../alumnos/salud.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { ConflictoError, esRepetido } from '../comun/errores.js';
import { Prisma } from '../generado/prisma/client.js';
import type { Aprobacion, DatosDePreinscripcion, Preinscripcion } from './preinscripciones.esquemas.js';
import { PreinscripcionesService, yaEsta } from './preinscripciones.service.js';

const CAMBIO = 'Los datos cambiaron mientras la revisabas. Volvé a mirarlos antes de aprobar.';

/** Aprobar o rechazar una preinscripción (#64, CU-05, RN-27, RN-29). Si dos personas la resuelven a la vez, vale la primera. */
@Injectable()
export class ResolucionService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly preinscripciones: PreinscripcionesService,
    private readonly altasYBajas: AltasYBajasService,
    private readonly familia: FamiliaService,
    private readonly salud: SaludDelAlumnoService,
  ) {}

  async aprobar(contexto: ContextoDeEscuela, id: bigint, { reactivar, tutoresExistentes }: Aprobacion): Promise<Preinscripcion> {
    const vistos = await this.baseDeDatos.enEscuela(contexto, (tx) => this.pendiente(tx, contexto, id));
    // Las contraseñas de los tutores nuevos se calculan antes, para no demorar la transacción.
    const vinculos = await Promise.all(
      vistos.tutores.map(async ({ dni, parentesco, ...datos }) => {
        const existe = tutoresExistentes.includes(dni);
        return { dni, existe, vincular: await this.familia.prepararVinculo({ dni, parentesco, datos: existe ? null : datos }) };
      }),
    );
    return this.baseDeDatos
      .enEscuela(contexto, async (tx) => {
        await tx.$queryRaw`select 1 as ok from preinscripcion where escuela_id = ${contexto.escuelaId} and id = ${id} for update`;
        const datos = await this.pendiente(tx, contexto, id);
        if (JSON.stringify(datos) !== JSON.stringify(vistos)) throw new ConflictoError(CAMBIO);
        for (const { dni, existe } of vinculos) {
          const encontrados = await tx.$queryRaw<unknown[]>`select 1 as ok from identidad_de_tutor(${dni})`;
          if (encontrados.length > 0 !== existe) throw new ConflictoError(CAMBIO);
        }
        const { alumnoId, yaVinculados } = reactivar ? await this.reactivar(tx, contexto, BigInt(reactivar), datos) : await this.crear(tx, contexto, datos);
        for (const { dni, vincular } of vinculos) if (!yaVinculados.has(dni)) await vincular(tx, contexto, alumnoId);
        await this.salud.completar(tx, contexto, alumnoId, datos.salud);
        return this.resolver(tx, contexto, id, 'aprobar_preinscripcion', {
          estado: 'aprobada', alumno_id: alumnoId, datos: Prisma.DbNull, dni_alumno: null,
        });
      })
      .catch((error: unknown) => {
        // El mismo alumno o tutor se cargó a la vez por otro camino.
        if (esRepetido(error)) throw new ConflictoError(CAMBIO);
        throw error;
      });
  }

  rechazar(contexto: ContextoDeEscuela, id: bigint): Promise<Preinscripcion> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      await tx.$queryRaw`select 1 as ok from preinscripcion where escuela_id = ${contexto.escuelaId} and id = ${id} for update`;
      await this.pendiente(tx, contexto, id);
      return this.resolver(tx, contexto, id, 'rechazar_preinscripcion', { estado: 'rechazada' });
    });
  }

  private async pendiente(tx: Transaccion, contexto: ContextoDeEscuela, id: bigint): Promise<DatosDePreinscripcion> {
    const { estado, datos } = await this.preinscripciones.leer(tx, contexto.escuelaId, id);
    if (estado !== 'pendiente' || !datos?.salud) throw new ConflictoError(yaEsta(estado));
    return { ...datos, salud: datos.salud };
  }

  private async crear(tx: Transaccion, contexto: ContextoDeEscuela, { alumno }: DatosDePreinscripcion): Promise<AlumnoResuelto> {
    return { alumnoId: await this.altasYBajas.crear(tx, contexto, { ...alumno, observaciones: null }), yaVinculados: new Set() };
  }

  /** Vuelve el mismo alumno, con los datos que la familia acaba de completar. Conserva sus tutores, su deuda y su historial. */
  private async reactivar(tx: Transaccion, contexto: ContextoDeEscuela, alumnoId: bigint, { alumno }: DatosDePreinscripcion): Promise<AlumnoResuelto> {
    const antes = await this.altasYBajas.volver(tx, contexto, alumnoId);
    if (antes.dni !== alumno.dni) throw new ConflictoError(CAMBIO);
    await this.altasYBajas.corregir(tx, contexto, antes, { ...alumno, observaciones: antes.observaciones });
    const vinculados = await tx.alumno_tutor.findMany({ where: { escuela_id: contexto.escuelaId, alumno_id: alumnoId }, select: { tutor: { select: { dni: true } } } });
    return { alumnoId, yaVinculados: new Set(vinculados.map(({ tutor }) => tutor.dni)) };
  }

  private async resolver(tx: Transaccion, contexto: ContextoDeEscuela, id: bigint, accion: string, cambios: Prisma.preinscripcionUncheckedUpdateInput): Promise<Preinscripcion> {
    await tx.preinscripcion.update({ where: { id }, data: { ...cambios, resuelta_por: contexto.usuarioId, resuelta_en: new Date() } });
    await this.auditoria.registrar(tx, contexto, { entidad: 'preinscripcion', entidadId: id, accion });
    return this.preinscripciones.leer(tx, contexto.escuelaId, id);
  }
}

interface AlumnoResuelto {
  alumnoId: bigint;
  yaVinculados: Set<string>;
}
