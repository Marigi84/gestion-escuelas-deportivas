import { Controller, Delete, Get, HttpCode, Inject } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { NoAutenticadoError } from '../comun/errores.js';
import { esquemaDeSesion, type SesionActual, sesionDeDemostracion } from '../comun/sesion-provisoria.js';
import { ApiErrores } from '../contrato/api-errores.js';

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
  @ApiResponse({ status: 200, description: 'La sesión actual.', standardSchema: esquemaDeSesion })
  @ApiErrores(401)
  consultar(): SesionActual {
    if (!this.configuracion.sesionDeDemostracion) throw new NoAutenticadoError();
    return sesionDeDemostracion();
  }

  /** Cerrar sesión. Con la sesión de demostración no hay nada que cerrar: responde que salió bien. */
  @Delete()
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'Se cerró la sesión.' })
  @ApiErrores(401, 403)
  cerrar(): void {
    if (!this.configuracion.sesionDeDemostracion) throw new NoAutenticadoError();
  }
}
