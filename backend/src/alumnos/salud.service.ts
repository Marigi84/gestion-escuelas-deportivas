import { BadRequestException, Injectable } from '@nestjs/common';
import { ArchivosService } from '../archivos/archivos.service.js';
import { formatoDe, JPG, PDF, PNG } from '../archivos/formatos.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { crearToken } from '../comun/cookies.js';
import { NoEncontradoError } from '../comun/errores.js';
import { NO_EXISTE_EL_ALUMNO } from './alumnos.service.js';
import type { CambiosDeSalud, EnlaceAlApto, SaludDelAlumno } from './salud.esquemas.js';

/** Vercel recibe hasta 4,5 MB por pedido (ADR-013). */
export const TAMANO_MAXIMO_DEL_APTO = 4 * 1024 * 1024;
const VIGENCIA_DEL_ENLACE = 5 * 60;
const SIN_APTO = 'El alumno no tiene un apto médico cargado.';

/** Donde están los aptos médicos de una escuela. Se borra entera antes de anonimizarla (RN-42). */
export const carpetaPrivada = (escuelaId: bigint): string => `privados/escuela-${escuelaId}`;

/**
 * Los datos de salud de un alumno (#61, RN-26, RNF-10). Son los únicos lugares del backend que los leen: no van en
 * la ficha, los listados ni la copia sin conexión. La auditoría dice quién los cambió, sin el contenido.
 */
@Injectable()
export class SaludDelAlumnoService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly archivos: ArchivosService,
    private readonly auditoria: AuditoriaService,
  ) {}

  consultar(contexto: ContextoDeEscuela, id: bigint): Promise<SaludDelAlumno> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leer(tx, contexto.escuelaId, id));
  }

  modificar(contexto: ContextoDeEscuela, id: bigint, cambios: CambiosDeSalud): Promise<SaludDelAlumno> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.guardar(tx, contexto, id, () => cambios));
  }

  /** Lo que contestó la familia en el formulario (CU-05). Lo que dejó en blanco no borra lo que ya estaba. */
  async completar(tx: Transaccion, contexto: ContextoDeEscuela, id: bigint, { alergias, condicionesMedicas }: CambiosDeSalud): Promise<void> {
    await this.guardar(tx, contexto, id, (antes) => ({ alergias: alergias ?? antes.alergias, condicionesMedicas: condicionesMedicas ?? antes.condicionesMedicas }));
  }

  private async guardar(tx: Transaccion, contexto: ContextoDeEscuela, id: bigint, cambiar: (antes: SaludDelAlumno) => CambiosDeSalud): Promise<SaludDelAlumno> {
    const antes = await this.leer(tx, contexto.escuelaId, id);
    const { alergias, condicionesMedicas } = cambiar(antes);
    if (antes.alergias === alergias && antes.condicionesMedicas === condicionesMedicas) return antes;
    const datos = { alergias, condiciones_medicas: condicionesMedicas };
    await tx.datos_salud.upsert({ where: { alumno_id: id }, update: datos, create: { alumno_id: id, escuela_id: contexto.escuelaId, ...datos } });
    await this.registrar(tx, contexto, id, 'modificar_salud');
    return this.leer(tx, contexto.escuelaId, id);
  }

  /** Guarda el nuevo y, cuando la base ya lo usa, borra el anterior: si algo falla, sigue el que estaba. */
  async cargarApto(contexto: ContextoDeEscuela, id: bigint, contenido: Buffer): Promise<SaludDelAlumno> {
    const formato = formatoDe(contenido, [PDF, JPG, PNG]);
    if (!formato) throw new BadRequestException('El apto médico tiene que ser un PDF o una imagen JPG o PNG.');
    await this.consultar(contexto, id); // Si no es un alumno de la escuela, no se sube nada.
    const ruta = `${carpetaPrivada(contexto.escuelaId)}/alumno-${id}/${crearToken()}.${formato.extension}`;
    await this.archivos.guardar(ruta, contenido, formato.tipo);
    try {
      const { anterior, salud } = await this.baseDeDatos.enEscuela(contexto, async (tx) => {
        await tx.$queryRaw`select 1 as ok from alumno where escuela_id = ${contexto.escuelaId} and id = ${id} for update`;
        const previa = await this.rutaDelApto(tx, contexto.escuelaId, id);
        const datos = { apto_medico_ruta: ruta };
        await tx.datos_salud.upsert({ where: { alumno_id: id }, update: datos, create: { alumno_id: id, escuela_id: contexto.escuelaId, ...datos } });
        await this.registrar(tx, contexto, id, 'cargar_apto_medico');
        return { anterior: previa, salud: await this.leer(tx, contexto.escuelaId, id) };
      });
      if (anterior) await this.archivos.borrarSinFallar(anterior);
      return salud;
    } catch (error) {
      await this.archivos.borrarSinFallar(ruta);
      throw error;
    }
  }

  async enlaceAlApto(contexto: ContextoDeEscuela, id: bigint): Promise<EnlaceAlApto> {
    const ruta = await this.baseDeDatos.enEscuela(contexto, (tx) => this.rutaDelApto(tx, contexto.escuelaId, id));
    if (!ruta) throw new NoEncontradoError(SIN_APTO);
    return { enlace: await this.archivos.enlaceTemporal(ruta, VIGENCIA_DEL_ENLACE, `apto-medico.${ruta.split('.').at(-1)}`) };
  }

  /** Primero el archivo: si no se puede borrar, la persona se entera y prueba de nuevo, en lugar de quedar guardado sin que nadie lo vea. */
  async borrarApto(contexto: ContextoDeEscuela, id: bigint): Promise<SaludDelAlumno> {
    const ruta = await this.baseDeDatos.enEscuela(contexto, (tx) => this.rutaDelApto(tx, contexto.escuelaId, id));
    if (!ruta) throw new NoEncontradoError(SIN_APTO);
    await this.archivos.borrar(ruta);
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      // Si mientras tanto alguien cargó otro, ese queda.
      const { count } = await tx.datos_salud.updateMany({ where: { alumno_id: id, escuela_id: contexto.escuelaId, apto_medico_ruta: ruta }, data: { apto_medico_ruta: null } });
      if (count > 0) await this.registrar(tx, contexto, id, 'borrar_apto_medico');
      return this.leer(tx, contexto.escuelaId, id);
    });
  }

  private async leer(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<SaludDelAlumno> {
    const [salud] = await tx.$queryRaw<SaludDelAlumno[]>`
      select s.alergias, s.condiciones_medicas as "condicionesMedicas", s.apto_medico_ruta is not null as "tieneAptoMedico"
      from alumno a left join datos_salud s on s.alumno_id = a.id and s.escuela_id = a.escuela_id
      where a.escuela_id = ${escuelaId} and a.id = ${id}`;
    if (!salud) throw new NoEncontradoError(NO_EXISTE_EL_ALUMNO);
    return salud;
  }

  private async rutaDelApto(tx: Transaccion, escuelaId: bigint, id: bigint): Promise<string | null> {
    const salud = await tx.datos_salud.findUnique({ where: { alumno_id: id, escuela_id: escuelaId }, select: { apto_medico_ruta: true } });
    return salud?.apto_medico_ruta ?? null;
  }

  private registrar(tx: Transaccion, contexto: ContextoDeEscuela, id: bigint, accion: string): Promise<void> {
    return this.auditoria.registrar(tx, contexto, { entidad: 'alumno', entidadId: id, accion });
  }
}
