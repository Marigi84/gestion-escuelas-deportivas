import { Injectable } from '@nestjs/common';
import { AdministradoresService } from '../administradores/administradores.service.js';
import { AuditoriaService, diferencias } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, fijarEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { ConflictoError, NoEncontradoError, ReglaDeNegocioError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { Prisma } from '../generado/prisma/client.js';
import { SesionesService } from '../sesion/sesiones.service.js';
import type { CambiosDeEscuela, DetalleDeEscuela, EscuelaCreada, EscuelaNueva, FiltroDeEscuelas, ListadoDeEscuelas } from './escuelas.esquemas.js';

/** Con qué empieza una escuela. El administrador lo cambia en Configuración; el recargo además se confirma cada mes (RN-08). */
const INICIAL = { diaVencimiento: 10, descuentoHermanos: 0, recargoAlVencer: 10, formasDePago: ['Efectivo', 'Transferencia'] };

/** RN-42: el plazo para reactivar termina a los 6 meses de la baja. Es el mismo que usa la anonimización (V8). */
const COLUMNAS = Prisma.sql`
  e.id::text as id, e.codigo, e.nombre, e.estado, e.fecha_alta::text as "fechaAlta", e.fecha_baja::text as "fechaBaja",
  (e.fecha_baja + interval '6 months')::date::text as "fechaLimite"`;

/** Las escuelas vistas por el superadministrador (CU-22, P-27 y P-28). No incluye alumnos ni pagos: eso es modo soporte (RN-43). */
@Injectable()
export class EscuelasService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly administradores: AdministradoresService,
    private readonly sesiones: SesionesService,
    private readonly auditoria: AuditoriaService,
    private readonly reloj: RelojDeNegocio,
  ) {}

  async listar({ estado, pagina, tamano }: FiltroDeEscuelas): Promise<ListadoDeEscuelas> {
    const [datos, total] = await Promise.all([
      this.baseDeDatos.$queryRaw<ListadoDeEscuelas['datos']>`
        select ${COLUMNAS} from escuela e ${estado ? Prisma.sql`where e.estado = ${estado}` : Prisma.empty}
        order by lower(e.nombre), e.id limit ${tamano} offset ${pagina * tamano}`,
      this.baseDeDatos.escuela.count({ where: estado ? { estado } : {} }),
    ]);
    return { datos, pagina, tamano, total };
  }

  consultar(id: bigint): Promise<DetalleDeEscuela> {
    return this.baseDeDatos.$transaction(async (tx) => {
      await fijarEscuela(tx, id);
      return this.leer(tx, id);
    });
  }

  /**
   * La escuela, su configuración inicial y su primer administrador, todo junto o nada (RN-41).
   * @param usuarioId quién la crea, o `null` si se registró sola: queda a nombre de su administrador.
   */
  async crear(usuarioId: bigint | null, { nombre, codigo, administrador }: EscuelaNueva): Promise<EscuelaCreada> {
    const { escuela, mail } = await this.baseDeDatos
      .$transaction(async (tx) => {
        if (await tx.escuela.findUnique({ where: { codigo }, select: { id: true } })) throw new ConflictoError(`Ya hay una escuela con la dirección "${codigo}".`);
        const { id } = await tx.escuela.create({
          data: { nombre, codigo, estado: 'activa', fecha_alta: new Date(this.reloj.hoy()) },
          select: { id: true },
        });
        await fijarEscuela(tx, id);
        await tx.configuracion.create({ data: { escuela_id: id, dia_vencimiento: INICIAL.diaVencimiento, descuento_hermanos: INICIAL.descuentoHermanos } });
        await tx.configuracion_recargo.create({ data: { escuela_id: id, escalon: 1, porcentaje: INICIAL.recargoAlVencer } });
        await tx.numerador_recibo.create({ data: { escuela_id: id, ultimo_numero: 0 } });
        const formas = await tx.forma_pago.findMany({ where: { nombre: { in: INICIAL.formasDePago } }, select: { id: true } });
        await tx.escuela_forma_pago.createMany({ data: formas.map((forma) => ({ escuela_id: id, forma_pago_id: forma.id })) });
        const mailDeAlta = await this.administradores.alta(tx, id, administrador);
        await this.registrar(tx, usuarioId ?? mailDeAlta.usuarioId, id, usuarioId === null ? 'registrarse' : 'crear', { codigo, nombre });
        return { escuela: await this.leer(tx, id), mail: mailDeAlta };
      })
      .catch((error: unknown) => {
        // Otra alta usó la misma dirección o el mismo mail entre el control y el guardado.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictoError('Esa dirección o ese mail se acaban de usar en otra alta. Revisalos y probá de nuevo.');
        }
        throw error;
      });
    return { escuela, mailEnviado: await this.administradores.avisar(mail, nombre, usuarioId === null ? 'registro' : 'invitacion') };
  }

  modificar(usuarioId: bigint, id: bigint, { nombre, ...contacto }: CambiosDeEscuela): Promise<DetalleDeEscuela> {
    return this.conEscuela(id, async (tx, antes) => {
      await tx.escuela.update({ where: { id }, data: { nombre } });
      await tx.configuracion.update({ where: { escuela_id: id }, data: contacto });
      const cambios = diferencias(antes, await this.leer(tx, id));
      if (cambios) await this.registrar(tx, usuarioId, id, 'modificar_datos', cambios);
    });
  }

  /** Nadie más puede entrar: las sesiones abiertas se cierran en el momento. Los datos se conservan 6 meses (RN-42). */
  darDeBaja(usuarioId: bigint, id: bigint): Promise<DetalleDeEscuela> {
    return this.conEscuela(id, async (tx, { estado }) => {
      if (estado === 'baja') throw new ConflictoError('La escuela ya está dada de baja.');
      await tx.escuela.update({ where: { id }, data: { estado: 'baja', fecha_baja: new Date(this.reloj.hoy()) } });
      await this.sesiones.cerrarLasDeEscuela(tx, id);
      await this.registrar(tx, usuarioId, id, 'dar_de_baja');
    });
  }

  reactivar(usuarioId: bigint, id: bigint): Promise<DetalleDeEscuela> {
    return this.conEscuela(id, async (tx, { estado, puedeReactivarse, fechaBaja }) => {
      if (estado === 'activa') throw new ConflictoError('La escuela ya está activa.');
      if (!puedeReactivarse) throw new ReglaDeNegocioError('RN-42', 'Ya pasaron los 6 meses desde la baja: la escuela no se puede reactivar.');
      await tx.escuela.update({ where: { id }, data: { estado: 'activa', fecha_baja: null } });
      await this.registrar(tx, usuarioId, id, 'reactivar', { fechaBaja });
    });
  }

  /** Corre el cambio con la escuela tomada, para que dos a la vez no se pisen, y devuelve cómo quedó. */
  private conEscuela(id: bigint, cambiar: (tx: Transaccion, antes: DetalleDeEscuela) => Promise<void>): Promise<DetalleDeEscuela> {
    return this.baseDeDatos.$transaction(async (tx) => {
      await fijarEscuela(tx, id);
      await tx.$queryRaw`select 1 as ok from escuela where id = ${id} for update`;
      await cambiar(tx, await this.leer(tx, id));
      return this.leer(tx, id);
    });
  }

  private async leer(tx: Transaccion, id: bigint): Promise<DetalleDeEscuela> {
    const [escuela] = await tx.$queryRaw<Omit<DetalleDeEscuela, 'puedeReactivarse'>[]>`
      select ${COLUMNAS}, e.fecha_anonimizacion::text as "fechaAnonimizacion", c.telefono, c.mail, c.direccion
      from escuela e left join configuracion c on c.escuela_id = e.id where e.id = ${id}`;
    if (!escuela) throw new NoEncontradoError('No existe esa escuela.');
    return { ...escuela, puedeReactivarse: escuela.fechaLimite !== null && this.reloj.hoy() < escuela.fechaLimite };
  }

  private registrar(tx: Transaccion, usuarioId: bigint, escuelaId: bigint, accion: string, detalle?: Prisma.InputJsonObject): Promise<void> {
    return this.auditoria.registrar(tx, { usuarioId, escuelaId }, { entidad: 'escuela', entidadId: escuelaId, accion, ...(detalle && { detalle }) });
  }
}
