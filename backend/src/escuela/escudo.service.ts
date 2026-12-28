import { BadRequestException, Injectable } from '@nestjs/common';
import { ArchivosService } from '../archivos/archivos.service.js';
import { formatoDe, JPG, PNG } from '../archivos/formatos.js';
import { AuditoriaService } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, fijarEscuela } from '../comun/base-de-datos.js';
import { crearToken } from '../comun/cookies.js';
import { NoEncontradoError } from '../comun/errores.js';
import { direccionDelEscudo } from './direccion-del-escudo.js';

export const TAMANO_MAXIMO_DEL_ESCUDO = 2 * 1024 * 1024;

const FORMATOS = [PNG, JPG];

/** El escudo de cada escuela: un archivo en el depósito privado, que entrega la API (#53, ADR-013). */
@Injectable()
export class EscudoService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly archivos: ArchivosService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Guarda el nuevo y, cuando la base ya lo usa, borra el anterior: en ningún momento la escuela queda sin escudo. */
  async reemplazar(contexto: ContextoDeEscuela, contenido: Buffer): Promise<{ escudo: string | null }> {
    const formato = formatoDe(contenido, FORMATOS);
    if (!formato) throw new BadRequestException('El escudo tiene que ser una imagen JPG o PNG.');
    const { escuelaId } = contexto;
    const ruta = `escudos/escuela-${escuelaId}/${crearToken()}.${formato.extension}`;
    await this.archivos.guardar(ruta, contenido, formato.tipo);
    try {
      const { codigo, anterior } = await this.baseDeDatos.enEscuela(contexto, async (tx) => {
        const [previa] = await tx.$queryRaw<{ logo_ruta: string | null }[]>`
          select logo_ruta from configuracion where escuela_id = ${escuelaId} for update`;
        await tx.configuracion.update({ where: { escuela_id: escuelaId }, data: { logo_ruta: ruta } });
        await this.auditoria.registrar(tx, contexto, { entidad: 'escuela', entidadId: escuelaId, accion: 'cambiar_escudo' });
        const escuela = await tx.escuela.findUniqueOrThrow({ where: { id: escuelaId }, select: { codigo: true } });
        return { codigo: escuela.codigo, anterior: previa?.logo_ruta };
      });
      if (anterior) await this.archivos.borrarSinFallar(anterior);
      return { escudo: direccionDelEscudo(codigo, ruta) };
    } catch (error) {
      await this.archivos.borrarSinFallar(ruta);
      throw error;
    }
  }

  /** Solo entrega el escudo actual de la escuela: ningún otro archivo del depósito se puede pedir por acá. */
  async leer(codigo: string, archivo: string): Promise<{ contenido: Buffer; tipo: string }> {
    const ruta = await this.baseDeDatos.$transaction(async (tx) => {
      const escuela = await tx.escuela.findUnique({ where: { codigo }, select: { id: true } });
      if (!escuela) return null;
      await fijarEscuela(tx, escuela.id);
      return (await tx.configuracion.findUnique({ where: { escuela_id: escuela.id }, select: { logo_ruta: true } }))?.logo_ruta;
    });
    const formato = FORMATOS.find(({ extension }) => ruta?.endsWith(`.${extension}`));
    if (!ruta || !formato || ruta.split('/').at(-1) !== archivo) throw new NoEncontradoError();
    return { contenido: await this.archivos.leer(ruta), tipo: formato.tipo };
  }
}
