import { Controller, Get } from '@nestjs/common';
import { NoAutenticadoError } from '../comun/errores';

/**
 * Controlador provisorio: todavía no hay inicio de sesión (llega en el Sprint 3, ADR-011), así que
 * siempre responde que no hay sesión. La aplicación web lo usa para elegir la zona.
 */
@Controller('sesion')
export class SesionController {
  @Get()
  consultar(): never {
    throw new NoAutenticadoError();
  }
}
