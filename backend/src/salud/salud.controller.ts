import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';
import { BaseDeDatos } from '../comun/base-de-datos.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { SinSesion } from '../sesion/sesion.guardia.js';

const esquemaDeSalud = z.object({ estado: z.literal('UP') }).meta({ id: 'Salud' });

/** Salud de la API, para el monitoreo y las pruebas de humo después de cada despliegue. */
@SinSesion()
@Controller('salud')
export class SaludController {
  constructor(private readonly baseDeDatos: BaseDeDatos) {}

  @Get()
  @ApiResponse({ status: 200, description: 'La API y la base responden.', standardSchema: esquemaDeSalud })
  @ApiErrores(503)
  async consultar(): Promise<z.infer<typeof esquemaDeSalud>> {
    try {
      await this.baseDeDatos.$queryRaw`select 1`;
    } catch {
      throw new ServiceUnavailableException('La base de datos no responde.');
    }
    return { estado: 'UP' };
  }
}
