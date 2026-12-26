import { Injectable } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos } from '../comun/base-de-datos.js';
import { ConflictoError, NoEncontradoError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { INACTIVIDAD_MAXIMA, type Sesion, type SesionCreada, SesionesService } from '../sesion/sesiones.service.js';
import type { AccesosDeSoporte, Paginacion } from './soporte.esquemas.js';

/**
 * Modo soporte (CU-23, RN-43): el superadministrador consulta una escuela con una sesión que la tiene como activa. Que
 * sea solo de lectura lo controla la guardia de sesión. La hora de salida la anota la base al borrarse la sesión (V12).
 */
@Injectable()
export class SoporteService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly sesiones: SesionesService,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
  ) {}

  entrar(sesion: Sesion, token: string, escuelaId: bigint): Promise<SesionCreada> {
    const { usuarioId, venceEn } = sesion;
    return this.baseDeDatos.enEscuela({ escuelaId, usuarioId }, async (tx) => {
      const escuela = await tx.escuela.findUnique({ where: { id: escuelaId }, select: { estado: true } });
      if (!escuela) throw new NoEncontradoError('No existe esa escuela.');
      if (escuela.estado !== 'activa') throw new ConflictoError('La escuela está dada de baja. Para entrar en modo soporte, primero reactivala.');
      await this.sesiones.cerrar(tx, token);
      const acceso = await tx.acceso_soporte.create({
        data: { usuario_id: usuarioId, escuela_id: escuelaId, inicio: this.reloj.ahora() },
        select: { id: true },
      });
      await this.auditoria.registrar(tx, { usuarioId, escuelaId }, { entidad: 'escuela', entidadId: escuelaId, accion: 'entrar_en_modo_soporte' });
      return this.sesiones.crear(tx, { usuarioId, rol: 'superadmin', escuelaId, accesoSoporteId: acceso.id, venceEn });
    });
  }

  /** Vuelve a la plataforma con una sesión nueva, sin alargar las 8 horas. */
  salir(sesion: Sesion, token: string): Promise<SesionCreada> {
    const { usuarioId, escuelaId, venceEn } = sesion;
    if (escuelaId === null) throw new ConflictoError('No estás en modo soporte.');
    return this.baseDeDatos.enEscuela({ escuelaId, usuarioId }, async (tx) => {
      await this.sesiones.cerrar(tx, token);
      await this.auditoria.registrar(tx, { usuarioId, escuelaId }, { entidad: 'escuela', entidadId: escuelaId, accion: 'salir_del_modo_soporte' });
      return this.sesiones.crear(tx, { usuarioId, rol: 'superadmin', escuelaId: null, venceEn });
    });
  }

  /** Los más nuevos primero. Una sesión vencida que todavía no se borró ya cuenta como terminada. */
  listar(usuarioId: bigint, { pagina, tamano }: Paginacion): Promise<AccesosDeSoporte> {
    const ahora = this.reloj.ahora();
    return this.baseDeDatos.comoUsuario(usuarioId, async (tx) => {
      const filas = await tx.$queryRaw<{ id: string; usuario: string; escuela: string; inicio: Date; fin: Date | null; limite: Date | null }[]>`
        select a.id::text as id, coalesce(nullif(concat_ws(' ', u.nombre, u.apellido), ''), u.mail, '') as usuario, e.nombre as escuela, a.inicio, a.fin,
          least(s.vence_en, s.ultima_actividad + ${INACTIVIDAD_MAXIMA} * interval '1 millisecond') as limite
        from acceso_soporte a
          join usuario u on u.id = a.usuario_id
          join escuela e on e.id = a.escuela_id
          left join sesion s on s.acceso_soporte_id = a.id
        order by a.inicio desc, a.id desc limit ${tamano} offset ${pagina * tamano}`;
      const datos = filas.map(({ limite, inicio, fin, ...fila }) => {
        const salida = fin ?? (limite !== null && limite <= ahora ? limite : null);
        return { ...fila, inicio: inicio.toISOString(), fin: salida?.toISOString() ?? null };
      });
      return { datos, pagina, tamano, total: await tx.acceso_soporte.count() };
    });
  }
}
