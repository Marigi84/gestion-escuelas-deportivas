import { Inject, Injectable } from '@nestjs/common';
import { BaseDeDatos } from '../comun/base-de-datos.js';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { AccesoDenegadoError, ConflictoError, ServicioNoDisponibleError } from '../comun/errores.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';
import { ContrasenasService } from '../contrasena/contrasenas.service.js';
import { EscuelasService } from '../plataforma/escuelas.service.js';
import { codigoDesdeElNombre, codigoLibre } from './codigo-de-escuela.js';
import type { RegistroDeEscuela } from './registro.esquemas.js';

/** Para que un abuso del formulario no agote los mails del día, que también hacen falta para las contraseñas. */
const ESCUELAS_POR_DIA = 20;
const INTENTOS = 3;

/** Registro público de escuelas (CU-22, RN-41). Se abre con `REGISTRO_ABIERTO=si`. */
@Injectable()
export class RegistroService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly escuelas: EscuelasService,
    private readonly contrasenas: ContrasenasService,
    private readonly reloj: RelojDeNegocio,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
  ) {}

  get abierto(): boolean {
    return this.configuracion.registroAbierto === true;
  }

  async registrar(datos: RegistroDeEscuela): Promise<void> {
    if (!this.abierto) throw new AccesoDenegadoError('El registro de escuelas todavía no está abierto.', 'REGISTRO_CERRADO');
    // Antes de mirar el mail, para que la respuesta sea la misma tenga o no cuenta.
    const deHoy = await this.baseDeDatos.escuela.count({ where: { fecha_alta: new Date(this.reloj.hoy()) } });
    if (deHoy >= ESCUELAS_POR_DIA) throw new ServicioNoDisponibleError('Por hoy no podemos recibir más registros. Probá mañana.');
    await this.contrasenas.conDemoraMinima(() => this.crearOAvisar(datos));
  }

  private async crearOAvisar({ nombre, administrador }: RegistroDeEscuela): Promise<void> {
    for (let intento = 1; ; intento++) {
      if (await this.tieneCuenta(administrador.mail)) return this.contrasenas.avisarCuentaExistente(administrador.mail);
      try {
        await this.escuelas.crear(null, { nombre, codigo: await this.elegirCodigo(nombre), administrador });
        return;
      } catch (error) {
        // Otro registro usó el mismo código o el mismo mail en el medio: se vuelve a mirar.
        if (!(error instanceof ConflictoError) || intento === INTENTOS) throw error;
      }
    }
  }

  private async tieneCuenta(mail: string): Promise<boolean> {
    const [cuenta] = await this.baseDeDatos.$queryRaw<unknown[]>`select 1 as ok from usuario where lower(mail) = lower(${mail})`;
    return cuenta !== undefined;
  }

  /** No se le pide a quien se registra: avisarle que uno está usado dejaría averiguar si un mail ya tiene cuenta. */
  private async elegirCodigo(nombre: string): Promise<string> {
    const codigo = codigoDesdeElNombre(nombre);
    const parecidas = await this.baseDeDatos.escuela.findMany({ where: { codigo: { startsWith: codigo } }, select: { codigo: true } });
    return codigoLibre(codigo, new Set(parecidas.map((escuela) => escuela.codigo)));
  }
}
