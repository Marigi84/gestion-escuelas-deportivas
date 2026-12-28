import { Injectable } from '@nestjs/common';
import { AlumnosService } from '../alumnos/alumnos.service.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { ConflictoError, NoEncontradoError, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { Prisma } from '../generado/prisma/client.js';
import { TutoresService } from '../tutores/tutores.service.js';
import type { DatosDePreinscripcion, Duplicados, FiltroDePreinscripciones, ListadoDePreinscripciones, Preinscripcion } from './preinscripciones.esquemas.js';

export const NO_EXISTE_LA_PREINSCRIPCION = 'No existe esa preinscripción.';
export const yaEsta = (estado: Preinscripcion['estado']): string => `La preinscripción ya está ${estado}. Actualizá la página.`;

/** El nombre sale del formulario mientras estén sus datos y, si se aprobó, del alumno. */
const RESUMEN = Prisma.sql`
  p.id::text as id, p.estado, to_json(p.recibida_en) as "recibidaEn", p.alumno_id::text as "alumnoId",
  case when p.datos is not null then json_build_object('nombre', p.datos #>> '{alumno,nombre}', 'apellido', p.datos #>> '{alumno,apellido}',
                                                       'categoria', left(p.datos #>> '{alumno,fechaNacimiento}', 4)::int)
       when a.id is not null then json_build_object('nombre', a.nombre, 'apellido', a.apellido, 'categoria', extract(year from a.fecha_nacimiento)::int)
  end as alumno,
  case when p.resuelta_en is not null then json_build_object('en', p.resuelta_en, 'por', coalesce(u.nombre || ' ' || u.apellido, u.mail, 'Usuario dado de baja')) end as resuelta`;
const ORIGEN = Prisma.sql`preinscripcion p left join alumno a on a.id = p.alumno_id left join usuario u on u.id = p.resuelta_por`;

/** Las preinscripciones de la escuela activa: revisar, buscar duplicados y corregir (#63, CU-05). */
@Injectable()
export class PreinscripcionesService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
    private readonly alumnos: AlumnosService,
    private readonly tutores: TutoresService,
    private readonly reloj: RelojDeNegocio,
  ) {}

  listar(contexto: ContextoDeEscuela, { estado, pagina, tamano }: FiltroDePreinscripciones): Promise<ListadoDePreinscripciones> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const [cuenta] = await tx.$queryRaw<{ total: number; pendientes: number }[]>`
        select (count(*) filter (where estado = ${estado}))::int as total, (count(*) filter (where estado = 'pendiente'))::int as pendientes
        from preinscripcion where escuela_id = ${contexto.escuelaId}`;
      const datos = await tx.$queryRaw<ListadoDePreinscripciones['datos']>`
        select ${RESUMEN} from ${ORIGEN} where p.escuela_id = ${contexto.escuelaId} and p.estado = ${estado}
        order by coalesce(p.resuelta_en, p.recibida_en) desc, p.id desc limit ${tamano} offset ${pagina * tamano}`;
      return { datos, pagina, tamano, total: cuenta?.total ?? 0, pendientes: cuenta?.pendientes ?? 0 };
    });
  }

  /** @param conSalud en modo soporte, los datos de salud no salen del servidor (RNF-10). */
  async consultar(contexto: ContextoDeEscuela, id: bigint, conSalud: boolean): Promise<Preinscripcion> {
    const preinscripcion = await this.baseDeDatos.enEscuela(contexto, (tx) => this.leer(tx, contexto.escuelaId, id));
    if (preinscripcion.datos && !conSalud) preinscripcion.datos.salud = null;
    return preinscripcion;
  }

  /** Solo mientras está pendiente. La auditoría dice qué cambió sin los valores, que se tienen que poder borrar (RN-27). */
  corregir(contexto: ContextoDeEscuela, id: bigint, datos: DatosDePreinscripcion): Promise<Preinscripcion> {
    if (datos.alumno.fechaNacimiento > this.reloj.hoy()) throw new ReglaDeNegocioError('RN-26', 'La fecha de nacimiento no puede ser posterior a hoy.');
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const { count } = await tx.preinscripcion.updateMany({
        where: { id, escuela_id: contexto.escuelaId, estado: 'pendiente' },
        data: { datos, dni_alumno: datos.alumno.dni },
      });
      const corregida = await this.leer(tx, contexto.escuelaId, id);
      if (count === 0) throw new ConflictoError(yaEsta(corregida.estado));
      await this.auditoria.registrar(tx, contexto, { entidad: 'preinscripcion', entidadId: id, accion: 'corregir_preinscripcion' });
      return corregida;
    });
  }

  /** Avisa si el alumno, sus tutores u otra pendiente ya están cargados (RN-29). */
  async duplicados(contexto: ContextoDeEscuela, id: bigint): Promise<Duplicados> {
    const { datos, estado, pendientes } = await this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const preinscripcion = await this.leer(tx, contexto.escuelaId, id);
      const otras = await tx.$queryRaw<Duplicados['pendientes']>`
        select otra.id::text as id, otra.datos #>> '{alumno,nombre}' as nombre, otra.datos #>> '{alumno,apellido}' as apellido, to_json(otra.recibida_en) as "recibidaEn"
        from preinscripcion p join preinscripcion otra on otra.escuela_id = p.escuela_id and otra.dni_alumno = p.dni_alumno and otra.id <> p.id and otra.estado = 'pendiente'
        where p.escuela_id = ${contexto.escuelaId} and p.id = ${id} order by otra.recibida_en, otra.id`;
      return { ...preinscripcion, pendientes: otras };
    });
    // Una vez resuelta ya no hay nada que avisar.
    if (!datos || estado !== 'pendiente') return { alumno: null, tutores: [], pendientes: [] };
    const { alumno: encontrado } = await this.alumnos.identificar(contexto, datos.alumno.dni);
    const alumno = encontrado && { ...encontrado, deuda: (await this.alumnos.consultar(contexto, BigInt(encontrado.id))).deuda.total };
    const tutores: Duplicados['tutores'] = [];
    for (const { dni } of datos.tutores) {
      const { tutor } = await this.tutores.identificar(contexto, dni);
      if (tutor) tutores.push({ dni, ...tutor });
    }
    return { alumno, tutores, pendientes };
  }

  async leer(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<Preinscripcion> {
    const [preinscripcion] = await tx.$queryRaw<Preinscripcion[]>`
      select ${RESUMEN}, p.datos from ${ORIGEN} where p.escuela_id = ${escuelaId} and p.id = ${id}`;
    // ADR-014: no se revela si es de otra escuela.
    if (!preinscripcion) throw new NoEncontradoError(NO_EXISTE_LA_PREINSCRIPCION);
    return preinscripcion;
  }
}
