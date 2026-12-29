import { Injectable } from '@nestjs/common';
import { AuditoriaService, diferencias } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { ConflictoError, esRepetido, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import type { Prisma } from '../generado/prisma/client.js';
import type { AltaDeAlumno, CambiosDeAlumno, FichaDeAlumno } from './alumnos.esquemas.js';
import { AlumnosService } from './alumnos.service.js';
import { FamiliaService } from './familia.service.js';

const YA_ESTA_CARGADO = 'Ya hay un alumno con ese DNI en la escuela.';

/** El alta directa de un alumno, sus datos, la baja y la reactivación (#59, #60, CU-06, CU-08). */
@Injectable()
export class AltasYBajasService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
    private readonly alumnos: AlumnosService,
    private readonly familia: FamiliaService,
  ) {}

  /** Crea juntos el alumno, su permanencia, sus tutores y su grupo familiar, o no crea nada (RN-28). */
  async darDeAlta(contexto: ContextoDeEscuela, { tutores, hermanoId, ...datos }: AltaDeAlumno): Promise<FichaDeAlumno> {
    const vinculos = await Promise.all(tutores.map((tutor) => this.familia.prepararVinculo(tutor)));
    return this.baseDeDatos
      .enEscuela(contexto, async (tx) => {
        const id = await this.crear(tx, contexto, datos);
        for (const vincular of vinculos) await vincular(tx, contexto, id);
        if (hermanoId) await this.familia.unir(tx, contexto, id, BigInt(hermanoId));
        return this.alumnos.leer(tx, contexto.escuelaId, id);
      })
      .catch((error: unknown) => {
        // Dos altas a la vez del mismo alumno, o del mismo tutor nuevo.
        if (esRepetido(error)) throw new ConflictoError('El alumno o uno de sus tutores se acaba de cargar. Buscalo y revisá antes de seguir.');
        throw error;
      });
  }

  /** El alumno con su primera permanencia, sin tutores: los suma quien lo llama, en la misma transacción (RN-26). */
  async crear(tx: Transaccion, contexto: ContextoDeEscuela, datos: CambiosDeAlumno): Promise<bigint> {
    this.controlarNacimiento(datos);
    if ((await tx.alumno.count({ where: { escuela_id: contexto.escuelaId, dni: datos.dni } })) > 0) throw new ConflictoError(YA_ESTA_CARGADO);
    const { id } = await tx.alumno.create({ data: { escuela_id: contexto.escuelaId, ...aColumnas(datos) }, select: { id: true } });
    await this.abrirPermanencia(tx, contexto, id);
    await this.registrar(tx, contexto, id, 'dar_de_alta');
    return id;
  }

  modificar(contexto: ContextoDeEscuela, id: bigint, cambios: CambiosDeAlumno): Promise<FichaDeAlumno> {
    return this.baseDeDatos
      .enEscuela(contexto, async (tx) => {
        await this.familia.tomarAlumnos(tx, contexto.escuelaId, [id]);
        await this.corregir(tx, contexto, await this.alumnos.leer(tx, contexto.escuelaId, id), cambios);
        return this.alumnos.leer(tx, contexto.escuelaId, id);
      })
      .catch((error: unknown) => {
        if (esRepetido(error)) throw new ConflictoError(YA_ESTA_CARGADO);
        throw error;
      });
  }

  /** Guarda lo que cambió de la ficha, con el alumno ya tomado. */
  async corregir(tx: Transaccion, contexto: ContextoDeEscuela, ficha: FichaDeAlumno, cambios: CambiosDeAlumno): Promise<void> {
    this.controlarNacimiento(cambios);
    const { dni, nombre, apellido, fechaNacimiento, domicilio, escuelaAsiste, observaciones } = ficha;
    const { observaciones: nuevas, ...resto } = cambios;
    // De las observaciones queda que cambiaron, no el texto: es libre y podría nombrar algo de salud (ADR-008).
    const detalle = {
      ...diferencias({ dni, nombre, apellido, fechaNacimiento, domicilio, escuelaAsiste }, resto),
      ...(nuevas !== observaciones && { observaciones: 'modificadas' }),
    };
    if (Object.keys(detalle).length === 0) return;
    const id = BigInt(ficha.id);
    await tx.alumno.update({ where: { id }, data: aColumnas(cambios) });
    await this.registrar(tx, contexto, id, 'modificar_alumno', detalle);
  }

  /** Cierra la permanencia con el motivo. La deuda, los tutores y el historial quedan (RN-32, RN-35). */
  darDeBaja(contexto: ContextoDeEscuela, id: bigint, motivo: string): Promise<FichaDeAlumno> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      await this.familia.tomarAlumnos(tx, contexto.escuelaId, [id]);
      const { count } = await tx.permanencia.updateMany({
        where: { escuela_id: contexto.escuelaId, alumno_id: id, fecha_baja: null },
        data: { fecha_baja: new Date(this.reloj.hoy()), motivo_baja: motivo, baja_por: contexto.usuarioId },
      });
      if (count === 0) throw new ConflictoError('El alumno ya está dado de baja.');
      await this.registrar(tx, contexto, id, 'dar_de_baja', { motivo });
      return this.alumnos.leer(tx, contexto.escuelaId, id);
    });
  }

  /** Vuelve con los datos que ya estaban y empieza otra permanencia (RN-34). Si la baja fue hoy, la deshace: los períodos no se superponen. */
  reactivar(contexto: ContextoDeEscuela, id: bigint): Promise<FichaDeAlumno> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      await this.volver(tx, contexto, id);
      return this.alumnos.leer(tx, contexto.escuelaId, id);
    });
  }

  /** La reactivación, para sumarla a otra transacción. Devuelve la ficha de antes, con el alumno tomado. */
  async volver(tx: Transaccion, contexto: ContextoDeEscuela, id: bigint): Promise<FichaDeAlumno> {
    await this.familia.tomarAlumnos(tx, contexto.escuelaId, [id]);
    const ficha = await this.alumnos.leer(tx, contexto.escuelaId, id);
    if (ficha.estado === 'activo') throw new ConflictoError('El alumno ya está activo.');
    const { count } = await tx.permanencia.updateMany({
      where: { escuela_id: contexto.escuelaId, alumno_id: id, fecha_baja: { gte: new Date(this.reloj.hoy()) } },
      data: { fecha_baja: null, motivo_baja: null, baja_por: null },
    });
    if (count === 0) await this.abrirPermanencia(tx, contexto, id);
    await this.registrar(tx, contexto, id, 'reactivar');
    return ficha;
  }

  private controlarNacimiento({ fechaNacimiento }: { fechaNacimiento: string }): void {
    if (fechaNacimiento > this.reloj.hoy()) throw new ReglaDeNegocioError('RN-26', 'La fecha de nacimiento no puede ser posterior a hoy.');
  }

  private async abrirPermanencia(tx: Transaccion, contexto: ContextoDeEscuela, alumnoId: bigint): Promise<void> {
    await tx.permanencia.create({
      data: { escuela_id: contexto.escuelaId, alumno_id: alumnoId, fecha_alta: new Date(this.reloj.hoy()), alta_por: contexto.usuarioId },
      select: { id: true },
    });
  }

  private registrar(tx: Transaccion, contexto: ContextoDeEscuela, alumnoId: bigint, accion: string, detalle?: Prisma.InputJsonObject): Promise<void> {
    return this.auditoria.registrar(tx, contexto, { entidad: 'alumno', entidadId: alumnoId, accion, ...(detalle && { detalle }) });
  }
}

const aColumnas = ({ fechaNacimiento, escuelaAsiste, ...resto }: CambiosDeAlumno): Omit<Prisma.alumnoUncheckedCreateInput, 'escuela_id'> => ({
  ...resto,
  fecha_nacimiento: new Date(fechaNacimiento),
  escuela_asiste: escuelaAsiste,
});
