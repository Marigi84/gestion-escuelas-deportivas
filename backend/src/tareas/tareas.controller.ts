import { Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SinCsrf } from '../csrf/csrf.guardia.js';
import { SinSesion } from '../sesion/sesion.guardia.js';
import { AnonimizacionService, type ResultadoDeAnonimizacion } from './anonimizacion.service.js';
import { GuardiaDeTareas } from './tareas.guardia.js';

/**
 * Las tareas programadas, que llama `tareas-diarias.yml`. No van en el contrato, porque la aplicación web no las usa.
 * Responden solo cantidades: el registro de GitHub Actions es público.
 */
@SinSesion()
@SinCsrf()
@UseGuards(GuardiaDeTareas)
@ApiExcludeController()
@Controller('tareas')
export class TareasController {
  constructor(private readonly anonimizacion: AnonimizacionService) {}

  @Post('anonimizacion')
  @HttpCode(200)
  anonimizar(): Promise<ResultadoDeAnonimizacion> {
    return this.anonimizacion.anonimizarVencidas();
  }
}
