import { Controller, Delete, Get, HttpCode, Inject } from '@nestjs/common';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { NoAutenticadoError } from '../comun/errores.js';
import { type SesionActual, sesionDeDemostracion } from '../comun/sesion-provisoria.js';

/**
 * Controlador provisorio: todavía no hay inicio de sesión (llega en el Sprint 3, ADR-011, #49), así que
 * responde que no hay sesión. La aplicación web lo usa para elegir la zona.
 *
 * Excepción: con SESION_DE_DEMOSTRACION=si (nunca en producción) responde una sesión de administrador de la
 * escuela de los datos ficticios, para poder usar la aplicación publicada en el entorno de prueba.
 */
@Controller('sesion')
export class SesionController {
  constructor(@Inject(CONFIGURACION) private readonly configuracion: Configuracion) {}

  @Get()
  consultar(): SesionActual {
    if (!this.configuracion.sesionDeDemostracion) throw new NoAutenticadoError();
    return sesionDeDemostracion();
  }

  /** Cerrar sesión. Con la sesión de demostración no hay nada que cerrar: responde que salió bien. */
  @Delete()
  @HttpCode(204)
  cerrar(): void {
    if (!this.configuracion.sesionDeDemostracion) throw new NoAutenticadoError();
  }
}
