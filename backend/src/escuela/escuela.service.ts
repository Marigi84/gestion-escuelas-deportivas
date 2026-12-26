import { Injectable } from '@nestjs/common';
import { AuditoriaService, diferencias } from '../auditoria/auditoria.service.js';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { NoEncontradoError, ReglaDeNegocioError } from '../comun/errores.js';
import { direccionDelEscudo } from './direccion-del-escudo.js';
import type { DatosDeEscuela, Disciplinas, Escuela, FormasDePago, ReglasDeCobro } from './escuela.esquemas.js';

/** RN-09: el segundo escalón va después del primero, y ninguno antes de que venza la cuota. */
function controlarRecargos({ diaVencimiento, recargos }: ReglasDeCobro): void {
  // "Al vencer" es el día siguiente al vencimiento.
  let anterior = diaVencimiento;
  for (const [indice, { dia }] of recargos.entries()) {
    if (indice === 1 && dia === null) throw new ReglaDeNegocioError('RN-09', 'El segundo recargo necesita un día del mes.');
    if (dia !== null && dia <= anterior) {
      throw new ReglaDeNegocioError(
        'RN-09',
        indice === 0 ? 'El recargo tiene que aplicarse después del día de vencimiento.' : 'El segundo recargo tiene que aplicarse después del primero.',
      );
    }
    anterior = dia ?? diaVencimiento + 1;
  }
}

/** Configuración de la escuela activa (CU-21, P-20): datos, reglas de cobro, disciplinas y formas de pago. */
@Injectable()
export class EscuelaService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly auditoria: AuditoriaService,
  ) {}

  consultar(contexto: ContextoDeEscuela): Promise<Escuela> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leer(tx, contexto.escuelaId));
  }

  modificarDatos(contexto: ContextoDeEscuela, { nombre, colorPrimario, colorSecundario, ...contacto }: DatosDeEscuela): Promise<Escuela> {
    return this.modificar(contexto, 'modificar_datos', async (tx) => {
      const id = contexto.escuelaId;
      await tx.escuela.update({ where: { id }, data: { nombre } });
      await tx.configuracion.update({
        where: { escuela_id: id },
        data: { ...contacto, color_primario: colorPrimario, color_secundario: colorSecundario },
      });
    });
  }

  /** Vale desde el próximo mes que se abra: los ya abiertos conservan sus valores (RN-03). */
  modificarCobro(contexto: ContextoDeEscuela, reglas: ReglasDeCobro): Promise<Escuela> {
    controlarRecargos(reglas);
    return this.modificar(contexto, 'modificar_reglas_de_cobro', async (tx) => {
      const escuela_id = contexto.escuelaId;
      await tx.configuracion.update({
        where: { escuela_id },
        data: { dia_vencimiento: reglas.diaVencimiento, descuento_hermanos: reglas.descuentoHermanos },
      });
      await tx.configuracion_recargo.deleteMany({ where: { escuela_id } });
      await tx.configuracion_recargo.createMany({ data: reglas.recargos.map((recargo, i) => ({ escuela_id, escalon: i + 1, ...recargo })) });
    });
  }

  /** El catálogo completo de la plataforma, con las que ofrece la escuela marcadas. */
  disciplinas(contexto: ContextoDeEscuela): Promise<Disciplinas> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leerDisciplinas(tx));
  }

  elegirDisciplinas(contexto: ContextoDeEscuela, elegidas: number[]): Promise<Disciplinas> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const escuela_id = contexto.escuelaId;
      await this.bloquear(tx, escuela_id);
      const antes = await this.leerDisciplinas(tx);
      if (elegidas.some((id) => !antes.disciplinas.some((disciplina) => disciplina.id === id))) {
        throw new NoEncontradoError('Alguna de las disciplinas no existe.');
      }
      await tx.escuela_disciplina.deleteMany({ where: { escuela_id, disciplina_id: { notIn: elegidas } } });
      await tx.escuela_disciplina.createMany({ data: [...new Set(elegidas)].map((disciplina_id) => ({ escuela_id, disciplina_id })), skipDuplicates: true });
      const despues = await this.leerDisciplinas(tx);
      const nombres = ({ disciplinas }: Disciplinas): { disciplinas: string[] } => ({
        disciplinas: disciplinas.filter((d) => d.ofrecida).map((d) => d.nombre),
      });
      await this.registrar(tx, contexto, 'elegir_disciplinas', diferencias(nombres(antes), nombres(despues)));
      return despues;
    });
  }

  formasDePago(contexto: ContextoDeEscuela): Promise<FormasDePago> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.leerFormasDePago(tx));
  }

  /** La fila no se borra al deshabilitarla: los pagos anteriores la conservan (RN-11). */
  habilitarFormaDePago(contexto: ContextoDeEscuela, id: number, habilitada: boolean): Promise<FormasDePago> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      const escuela_id = contexto.escuelaId;
      await this.bloquear(tx, escuela_id);
      const forma = (await this.leerFormasDePago(tx)).formasPago.find((f) => f.id === id);
      if (!forma) throw new NoEncontradoError('No existe esa forma de pago.');
      if (forma.habilitada !== habilitada) {
        await tx.escuela_forma_pago.upsert({
          where: { escuela_id_forma_pago_id: { escuela_id, forma_pago_id: id } },
          create: { escuela_id, forma_pago_id: id, habilitada },
          update: { habilitada },
        });
        await this.registrar(tx, contexto, habilitada ? 'habilitar_forma_de_pago' : 'deshabilitar_forma_de_pago', { formaDePago: forma.nombre });
      }
      return this.leerFormasDePago(tx);
    });
  }

  private modificar(contexto: ContextoDeEscuela, accion: string, cambiar: (tx: Transaccion) => Promise<void>): Promise<Escuela> {
    return this.baseDeDatos.enEscuela(contexto, async (tx) => {
      await this.bloquear(tx, contexto.escuelaId);
      const antes = await this.leer(tx, contexto.escuelaId);
      await cambiar(tx);
      const despues = await this.leer(tx, contexto.escuelaId);
      await this.registrar(tx, contexto, accion, diferencias(antes, despues));
      return despues;
    });
  }

  /** Dos administradores que guardan a la vez van de a uno, así la auditoría muestra lo que cambió cada uno. */
  private async bloquear(tx: Transaccion, escuelaId: bigint): Promise<void> {
    await tx.$queryRaw`select 1 as ok from configuracion where escuela_id = ${escuelaId} for update`;
  }

  /** Sin cambios no hay nada que registrar. */
  private async registrar(tx: Transaccion, contexto: ContextoDeEscuela, accion: string, detalle: ReturnType<typeof diferencias>): Promise<void> {
    if (detalle) await this.auditoria.registrar(tx, contexto, { entidad: 'escuela', entidadId: contexto.escuelaId, accion, detalle });
  }

  private async leer(tx: Transaccion, id: bigint): Promise<Escuela> {
    const { codigo, nombre, configuracion } = await tx.escuela.findUniqueOrThrow({
      where: { id },
      select: { codigo: true, nombre: true, configuracion: { include: { configuracion_recargo: { orderBy: { escalon: 'asc' } } } } },
    });
    if (!configuracion) throw new Error(`La escuela ${id} no tiene configuración.`);
    return {
      codigo,
      nombre,
      telefono: configuracion.telefono,
      mail: configuracion.mail,
      direccion: configuracion.direccion,
      colorPrimario: configuracion.color_primario,
      colorSecundario: configuracion.color_secundario,
      escudo: direccionDelEscudo(codigo, configuracion.logo_ruta),
      diaVencimiento: configuracion.dia_vencimiento,
      descuentoHermanos: configuracion.descuento_hermanos.toNumber(),
      recargos: configuracion.configuracion_recargo.map(({ porcentaje, dia }) => ({ porcentaje: porcentaje.toNumber(), dia })),
    };
  }

  private async leerDisciplinas(tx: Transaccion): Promise<Disciplinas> {
    // La seguridad por filas deja ver solo los vínculos de la escuela activa.
    const filas = await tx.disciplina.findMany({ include: { escuela_disciplina: true }, orderBy: { nombre: 'asc' } });
    return { disciplinas: filas.map(({ id, nombre, escuela_disciplina }) => ({ id, nombre, ofrecida: escuela_disciplina.length > 0 })) };
  }

  private async leerFormasDePago(tx: Transaccion): Promise<FormasDePago> {
    const filas = await tx.forma_pago.findMany({ include: { escuela_forma_pago: true }, orderBy: { id: 'asc' } });
    return { formasPago: filas.map(({ id, nombre, escuela_forma_pago: [vinculo] }) => ({ id, nombre, habilitada: vinculo?.habilitada ?? false })) };
  }
}
