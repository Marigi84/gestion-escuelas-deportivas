import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { BaseDeDatos } from '../comun/base-de-datos.js';

/** Salud de la API, para el monitoreo y las pruebas de humo después de cada despliegue. */
@Controller('salud')
export class SaludController {
  constructor(private readonly baseDeDatos: BaseDeDatos) {}

  @Get()
  async consultar(): Promise<{ estado: 'UP' }> {
    try {
      await this.baseDeDatos.$queryRaw`select 1`;
    } catch {
      throw new ServiceUnavailableException('La base de datos no responde.');
    }
    return { estado: 'UP' };
  }
}
