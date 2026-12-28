import { Injectable } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { ConflictoError, esRepetido, NoEncontradoError, ReglaDeNegocioError } from '../comun/errores.js';
import { COSTO_BCRYPT } from '../contrasena/contrasenas.service.js';
import { Prisma } from '../generado/prisma/client.js';
import type { FichaDeAlumno, TutorDelAlumno } from './alumnos.esquemas.js';
import { AlumnosService, NO_EXISTE_EL_ALUMNO } from './alumnos.service.js';

/** La familia de cada alumno: sus tutores y sus hermanos en la escuela (#62, CU-07, RN-06, RN-29). */
@Injectable()
export class FamiliaService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly alumnos: AlumnosService,
  ) {}

  /** Vincula a quien ya existe en la plataforma, o crea el tutor con su usuario (RN-45). */
  async vincularTutor(contexto: ContextoDeEscuela, alumnoId: bigint, tutor: TutorDelAlumno): Promise<FichaDeAlumno> {
    const vincular = await this.prepararVinculo(tutor);
    return this.baseDeDatos
      .enEscuela(contexto, async (tx) => {
        await this.tomarAlumnos(tx, contexto.escuelaId, [alumnoId]);
        await vincular(tx, contexto, alumnoId);
        return this.alumnos.leer(tx, contexto.escuelaId, alumnoId);
      })
      .catch((error: unknown) => {
        // La base rechaza el vínculo repetido y dos altas a la vez del mismo DNI (23505).
        if (esRepetido(error)) throw new ConflictoError('Ese tutor ya está vinculado al alumno, o se acaba de cargar. Actualizá la página y revisá.');
        throw error;
      });
  }

  /**
   * Devuelve cómo vincularlo adentro de una transacción. La contraseña inicial es el DNI, con cambio obligatorio
   * (RN-45), y se calcula antes para no demorarla.
   */
  async prepararVinculo({ dni, parentesco, datos }: TutorDelAlumno): Promise<(tx: Transaccion, contexto: ContextoDeEscuela, alumnoId: bigint) => Promise<void>> {
    const contrasenaHash = datos ? await hash(dni, COSTO_BCRYPT) : null;
    return async (tx, contexto, alumnoId) => {
      const [existente] = await tx.$queryRaw<{ nombre: string }[]>`select nombre from identidad_de_tutor(${dni})`;
      if (existente && datos) throw new ConflictoError(`Ya hay un tutor con el DNI ${dni}. Buscalo de nuevo y confirmá quién es.`);
      if (!existente && !datos) throw new ConflictoError(`No hay ningún tutor con el DNI ${dni}. Completá sus datos.`);
      const [vinculo] = await tx.$queryRaw<{ id: bigint }[]>`
        select vincular_tutor(${alumnoId}, ${dni}, ${datos?.nombre ?? null}, ${datos?.apellido ?? null}, ${datos?.telefono ?? null},
                              ${datos?.mail ?? null}, ${parentesco}, ${contrasenaHash}) as id`;
      if (!vinculo) throw new Error('La base no devolvió el tutor vinculado.');
      if (datos?.telefonoEmergencia) await tx.tutor.updateMany({ where: { id: vinculo.id }, data: { telefono_emergencia: datos.telefonoEmergencia } });
      await this.registrar(tx, contexto, alumnoId, 'vincular_tutor', { tutorId: vinculo.id.toString(), parentesco, nuevo: datos !== null });
    };
  }

  desvincularTutor(contexto: ContextoDeEscuela, alumnoId: bigint, tutorId: bigint): Promise<FichaDeAlumno> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      // El alumno queda tomado: dos bajas a la vez no lo dejan sin tutores.
      await this.tomarAlumnos(tx, contexto.escuelaId, [alumnoId]);
      const vinculos = await tx.alumno_tutor.findMany({ where: { alumno_id: alumnoId, escuela_id: contexto.escuelaId }, select: { tutor_id: true, parentesco: true } });
      const vinculo = vinculos.find(({ tutor_id }) => tutor_id === tutorId);
      if (!vinculo) throw new NoEncontradoError('Ese tutor no está vinculado al alumno.');
      if (vinculos.length === 1) throw new ReglaDeNegocioError('RN-26', 'El alumno tiene que tener al menos un tutor. Primero agregá a otra persona.');
      await tx.alumno_tutor.delete({ where: { alumno_id_tutor_id: { alumno_id: alumnoId, tutor_id: tutorId } } });
      await this.registrar(tx, contexto, alumnoId, 'desvincular_tutor', { tutorId: tutorId.toString(), parentesco: vinculo.parentesco });
      return this.alumnos.leer(tx, contexto.escuelaId, alumnoId);
    });
  }

  agregarHermano(contexto: ContextoDeEscuela, alumnoId: bigint, hermanoId: bigint): Promise<FichaDeAlumno> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      await this.unir(tx, contexto, alumnoId, hermanoId);
      return this.alumnos.leer(tx, contexto.escuelaId, alumnoId);
    });
  }

  /** Los dos quedan en el mismo grupo familiar. Si cada uno ya tenía el suyo, los grupos se unen. */
  async unir(tx: Transaccion, contexto: ContextoDeEscuela, alumnoId: bigint, hermanoId: bigint): Promise<void> {
    if (alumnoId === hermanoId) throw new ConflictoError('Elegí a otro alumno: es la misma persona.');
    await this.tomarGrupos(tx, contexto.escuelaId);
    const alumnos = await this.tomarAlumnos(tx, contexto.escuelaId, [alumnoId, hermanoId]);
    const grupos = [...new Set(alumnos.map(({ grupo }) => grupo))];
    if (grupos.length === 1 && grupos[0] !== null) throw new ConflictoError('Ya son hermanos en la escuela.');

    const [queda, ...sobran] = grupos.filter((grupo) => grupo !== null);
    const grupo = queda ?? (await tx.grupo_familiar.create({ data: { escuela_id: contexto.escuelaId }, select: { id: true } })).id;
    await tx.alumno.updateMany({
      where: { escuela_id: contexto.escuelaId, OR: [{ id: { in: [alumnoId, hermanoId] } }, { grupo_familiar_id: { in: sobran } }] },
      data: { grupo_familiar_id: grupo },
    });
    await tx.grupo_familiar.deleteMany({ where: { id: { in: sobran }, escuela_id: contexto.escuelaId } });
    await this.registrar(tx, contexto, alumnoId, 'agregar_hermano', { hermanoId: hermanoId.toString() });
  }

  /** Saca al alumno de su grupo familiar. Un grupo de uno solo no es un grupo: si queda uno, se borra. */
  salirDelGrupo(contexto: ContextoDeEscuela, alumnoId: bigint): Promise<FichaDeAlumno> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      await this.tomarGrupos(tx, contexto.escuelaId);
      const [alumno] = await this.tomarAlumnos(tx, contexto.escuelaId, [alumnoId]);
      const grupo = alumno?.grupo ?? null;
      if (grupo === null) throw new ConflictoError('El alumno no tiene hermanos cargados.');
      const delGrupo = { escuela_id: contexto.escuelaId, grupo_familiar_id: grupo };
      await tx.alumno.update({ where: { id: alumnoId }, data: { grupo_familiar_id: null } });
      if ((await tx.alumno.count({ where: delGrupo })) < 2) {
        await tx.alumno.updateMany({ where: delGrupo, data: { grupo_familiar_id: null } });
        await tx.grupo_familiar.delete({ where: { id: grupo } });
      }
      await this.registrar(tx, contexto, alumnoId, 'quitar_del_grupo_familiar');
      return this.alumnos.leer(tx, contexto.escuelaId, alumnoId);
    });
  }

  /** De a un cambio de grupos por escuela: si no, dos uniones a la vez podrían dejar un grupo partido. No frena lo demás de la escuela. */
  private async tomarGrupos(tx: Transaccion, escuelaId: bigint): Promise<void> {
    await tx.$queryRaw`select 1 as ok from escuela where id = ${escuelaId} for no key update`;
  }

  async tomarAlumnos(tx: Transaccion, escuelaId: bigint, ids: bigint[]): Promise<{ grupo: bigint | null }[]> {
    const alumnos = await tx.$queryRaw<{ grupo: bigint | null }[]>`
      select grupo_familiar_id as grupo from alumno where escuela_id = ${escuelaId} and id in (${Prisma.join(ids)}) order by id for update`;
    if (alumnos.length !== ids.length) throw new NoEncontradoError(NO_EXISTE_EL_ALUMNO);
    return alumnos;
  }

  private registrar(tx: Transaccion, contexto: ContextoDeEscuela, alumnoId: bigint, accion: string, detalle?: Prisma.InputJsonObject): Promise<void> {
    return this.auditoria.registrar(tx, contexto, { entidad: 'alumno', entidadId: alumnoId, accion, ...(detalle && { detalle }) });
  }
}
