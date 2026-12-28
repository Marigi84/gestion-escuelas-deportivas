import { Injectable } from '@nestjs/common';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { contiene } from '../comun/busqueda.js';
import { NoEncontradoError } from '../comun/errores.js';
import { Prisma } from '../generado/prisma/client.js';
import type { AlumnoEncontrado, Categorias, FichaDeAlumno, FiltroDeAlumnos, ListadoDeAlumnos } from './alumnos.esquemas.js';

/** De `v_alumno`, que no trae datos de salud (RN-26). */
const COLUMNAS = Prisma.sql`va.id::text as id, va.nombre, va.apellido, va.dni, va.categoria, case when va.activo then 'activo' else 'baja' end as estado`;

/** Los alumnos de la escuela activa: listado, categorías y ficha (#58, CU-08, CU-20). */
@Injectable()
export class AlumnosService {
  constructor(private readonly baseDeDatos: BaseDeDatos) {}

  listar(contexto: ContextoDeEscuela, { estado, categoria, texto, pagina, tamano }: FiltroDeAlumnos): Promise<ListadoDeAlumnos> {
    const condiciones = [Prisma.sql`va.escuela_id = ${contexto.escuelaId}`];
    if (estado) condiciones.push(Prisma.sql`va.activo = ${estado === 'activo'}`);
    if (categoria !== undefined) condiciones.push(Prisma.sql`va.categoria = ${categoria}`);
    if (texto) {
      condiciones.push(Prisma.sql`(${contiene(Prisma.sql`va.nombre || ' ' || va.apellido || ' ' || va.dni`, texto)}
        or exists (select 1 from alumno_tutor at join tutor t on t.id = at.tutor_id
                   where at.escuela_id = va.escuela_id and at.alumno_id = va.id
                     and ${contiene(Prisma.sql`t.nombre || ' ' || t.apellido || ' ' || t.dni`, texto)}))`);
    }
    const donde = Prisma.join(condiciones, ' and ');
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const [cuenta] = await tx.$queryRaw<{ total: number }[]>`select count(*)::int as total from v_alumno va where ${donde}`;
      // Los tutores vienen en la misma consulta: nada de una por alumno (ADR-015).
      const datos = await tx.$queryRaw<ListadoDeAlumnos['datos']>`
        select ${COLUMNAS},
          coalesce((select json_agg(json_build_object('id', t.id::text, 'nombre', t.nombre, 'apellido', t.apellido) order by t.apellido, t.nombre, t.id)
                    from alumno_tutor at join tutor t on t.id = at.tutor_id
                    where at.escuela_id = va.escuela_id and at.alumno_id = va.id), '[]') as tutores
        from v_alumno va where ${donde}
        order by para_buscar(va.apellido), para_buscar(va.nombre), va.id limit ${tamano} offset ${pagina * tamano}`;
      return { datos, pagina, tamano, total: cuenta?.total ?? 0 };
    });
  }

  categorias(contexto: ContextoDeEscuela): Promise<Categorias> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => ({
      categorias: await tx.$queryRaw<Categorias['categorias']>`
        select categoria, (count(*) filter (where activo))::int as activos
        from v_alumno where escuela_id = ${contexto.escuelaId} group by categoria order by categoria`,
    }));
  }

  consultar(contexto: ContextoDeEscuela, id: bigint): Promise<FichaDeAlumno> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leer(tx, contexto.escuelaId, id));
  }

  /** Para avisar antes del alta si ya está cargado, y ofrecer reactivarlo (RN-29). */
  identificar(contexto: ContextoDeEscuela, dni: string): Promise<AlumnoEncontrado> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const [alumno = null] = await tx.$queryRaw<NonNullable<AlumnoEncontrado['alumno']>[]>`
        select id::text as id, nombre, apellido, case when activo then 'activo' else 'baja' end as estado
        from v_alumno where escuela_id = ${contexto.escuelaId} and dni = ${dni}`;
      return { alumno };
    });
  }

  /** La ficha completa, sin datos de salud. */
  async leer(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<FichaDeAlumno> {
    const [ficha] = await tx.$queryRaw<FichaDeAlumno[]>`
      select ${COLUMNAS}, a.fecha_nacimiento::text as "fechaNacimiento", a.domicilio, a.escuela_asiste as "escuelaAsiste", a.observaciones,
        coalesce((select json_agg(json_build_object('id', t.id::text, 'nombre', t.nombre, 'apellido', t.apellido, 'parentesco', at.parentesco,
                                                    'telefono', t.telefono, 'mail', t.mail) order by t.apellido, t.nombre, t.id)
                  from alumno_tutor at join tutor t on t.id = at.tutor_id
                  where at.escuela_id = a.escuela_id and at.alumno_id = a.id), '[]') as tutores,
        coalesce((select json_agg(json_build_object('id', h.id::text, 'nombre', h.nombre, 'apellido', h.apellido, 'categoria', h.categoria,
                                                    'estado', case when h.activo then 'activo' else 'baja' end) order by h.fecha_nacimiento, h.id)
                  from alumno otro join v_alumno h on h.id = otro.id and h.escuela_id = otro.escuela_id
                  where otro.escuela_id = a.escuela_id and otro.grupo_familiar_id = a.grupo_familiar_id and otro.id <> a.id), '[]') as hermanos,
        coalesce((select json_agg(json_build_object('fechaAlta', p.fecha_alta, 'fechaBaja', p.fecha_baja, 'motivoBaja', p.motivo_baja) order by p.fecha_alta desc)
                  from permanencia p where p.escuela_id = a.escuela_id and p.alumno_id = a.id), '[]') as permanencias,
        json_build_object(
          'total', (select coalesce(sum(d.saldo), 0)::numeric(12, 2)::text from v_deuda d where d.escuela_id = a.escuela_id and d.alumno_id = a.id),
          'aFavor', (select coalesce(sum(s.saldo), 0)::numeric(12, 2)::text from v_saldo_a_favor s where s.escuela_id = a.escuela_id and s.alumno_id = a.id)
        ) as deuda
      from v_alumno va join alumno a on a.id = va.id and a.escuela_id = va.escuela_id
      where va.escuela_id = ${escuelaId} and va.id = ${id}`;
    // ADR-014: no se revela si es de otra escuela.
    if (!ficha) throw new NoEncontradoError(NO_EXISTE_EL_ALUMNO);
    return ficha;
  }
}

export const NO_EXISTE_EL_ALUMNO = 'No existe ese alumno.';
