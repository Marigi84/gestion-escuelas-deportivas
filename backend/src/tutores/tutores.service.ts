import { Injectable } from '@nestjs/common';
import { AuditoriaService, diferencias } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { contiene } from '../comun/busqueda.js';
import { NoEncontradoError } from '../comun/errores.js';
import { Prisma } from '../generado/prisma/client.js';
import type { CambiosDeTutor, FichaDeTutor, FiltroDeTutores, IdentidadDeTutor, ListadoDeTutores } from './tutores.esquemas.js';

/**
 * Los tutores con algún alumno en la escuela activa (#62, CU-07). Un tutor es una sola persona en toda la plataforma
 * (RN-45): la seguridad por filas deja ver solo a los de la escuela, y de ellos, solo sus alumnos de acá (V6).
 */
@Injectable()
export class TutoresService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar(contexto: ContextoDeEscuela, { texto, pagina, tamano }: FiltroDeTutores): Promise<ListadoDeTutores> {
    // Además de la seguridad por filas: el usuario de la sesión se vería a sí mismo si fuera tutor de otra escuela.
    const condiciones = [Prisma.sql`exists (select 1 from alumno_tutor at where at.tutor_id = t.id and at.escuela_id = ${contexto.escuelaId})`];
    if (texto) {
      condiciones.push(Prisma.sql`(${contiene(Prisma.sql`t.nombre || ' ' || t.apellido || ' ' || t.dni`, texto)}
        or exists (select 1 from alumno_tutor at join alumno a on a.id = at.alumno_id
                   where at.tutor_id = t.id and at.escuela_id = ${contexto.escuelaId} and ${contiene(Prisma.sql`a.nombre || ' ' || a.apellido || ' ' || a.dni`, texto)}))`);
    }
    const donde = Prisma.join(condiciones, ' and ');
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const [cuenta] = await tx.$queryRaw<{ total: number }[]>`select count(*)::int as total from tutor t where ${donde}`;
      const datos = await tx.$queryRaw<ListadoDeTutores['datos']>`
        select t.id::text as id, t.dni, t.nombre, t.apellido, t.telefono, t.mail,
          (select json_agg(json_build_object('id', a.id::text, 'nombre', a.nombre, 'apellido', a.apellido) order by a.apellido, a.nombre, a.id)
           from alumno_tutor at join alumno a on a.id = at.alumno_id
           where at.tutor_id = t.id and at.escuela_id = ${contexto.escuelaId}) as alumnos
        from tutor t where ${donde}
        order by para_buscar(t.apellido), para_buscar(t.nombre), t.id limit ${tamano} offset ${pagina * tamano}`;
      return { datos, pagina, tamano, total: cuenta?.total ?? 0 };
    });
  }

  consultar(contexto: ContextoDeEscuela, id: bigint): Promise<FichaDeTutor> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leer(tx, contexto.escuelaId, id));
  }

  /** Los datos son de la persona: el cambio vale también en sus otras escuelas. */
  modificar(contexto: ContextoDeEscuela, id: bigint, cambios: CambiosDeTutor): Promise<FichaDeTutor> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      await tx.$queryRaw`select 1 as ok from tutor where id = ${id} for update`;
      const { nombre, apellido, telefono, mail, telefonoEmergencia } = await this.leer(tx, contexto.escuelaId, id);
      const detalle = diferencias({ nombre, apellido, telefono, mail, telefonoEmergencia }, cambios);
      if (detalle) {
        const { telefonoEmergencia: telefono_emergencia, ...resto } = cambios;
        await tx.tutor.updateMany({ where: { id }, data: { ...resto, telefono_emergencia } });
        await this.auditoria.registrar(tx, contexto, { entidad: 'tutor', entidadId: id, accion: 'modificar_tutor', detalle });
      }
      return this.leer(tx, contexto.escuelaId, id);
    });
  }

  /** Para confirmar a quién se va a vincular (RN-29). Ver el nombre de alguien de otra escuela queda en la auditoría. */
  identificar(contexto: ContextoDeEscuela, dni: string): Promise<IdentidadDeTutor> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const [tutor = null] = await tx.$queryRaw<NonNullable<IdentidadDeTutor['tutor']>[]>`
        select nombre, apellido, en_la_escuela as "enLaEscuela" from identidad_de_tutor(${dni})`;
      if (tutor && !tutor.enLaEscuela) {
        const [{ id } = { id: 0n }] = await tx.$queryRaw<{ id: bigint }[]>`select tutor_id_por_dni(${dni}) as id`;
        await this.auditoria.registrar(tx, contexto, { entidad: 'tutor', entidadId: id, accion: 'consultar_tutor_de_otra_escuela' });
      }
      return { tutor };
    });
  }

  private async leer(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<FichaDeTutor> {
    const [tutor] = await tx.$queryRaw<(Omit<FichaDeTutor, 'alumnos'> & { alumnos: FichaDeTutor['alumnos'] | null })[]>`
      select t.id::text as id, t.dni, t.nombre, t.apellido, t.telefono, t.mail, t.telefono_emergencia as "telefonoEmergencia",
        (select json_agg(json_build_object('id', va.id::text, 'nombre', va.nombre, 'apellido', va.apellido, 'parentesco', at.parentesco,
                                           'estado', case when va.activo then 'activo' else 'baja' end) order by va.apellido, va.nombre, va.id)
         from alumno_tutor at join v_alumno va on va.id = at.alumno_id and va.escuela_id = at.escuela_id
         where at.tutor_id = t.id and at.escuela_id = ${escuelaId}) as alumnos
      from tutor t where t.id = ${id}`;
    // ADR-014: no se revela si es de otra escuela.
    if (!tutor?.alumnos) throw new NoEncontradoError(NO_EXISTE_EL_TUTOR);
    return { ...tutor, alumnos: tutor.alumnos };
  }
}

export const NO_EXISTE_EL_TUTOR = 'No existe ese tutor.';
