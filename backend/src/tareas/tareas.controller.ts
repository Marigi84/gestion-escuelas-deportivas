import { Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SinCsrf } from '../csrf/csrf.guardia.js';
import { SinSesion } from '../sesion/sesion.guardia.js';
import { BaseDeDatos } from '../comun/base-de-datos.js';
import { AnonimizacionService, type ResultadoDeAnonimizacion } from './anonimizacion.service.js';
import { RecargosService, type ResultadoDeRecargos } from './recargos.service.js';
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
  constructor(
    private readonly anonimizacion: AnonimizacionService,
    private readonly recargos: RecargosService,
    private readonly baseDeDatos: BaseDeDatos,
  ) {}

  @Post('anonimizacion')
  @HttpCode(200)
  anonimizar(): Promise<ResultadoDeAnonimizacion> {
    return this.anonimizacion.anonimizarVencidas();
  }

  @Post('recargos')
  @HttpCode(200)
  aplicarRecargos(): Promise<ResultadoDeRecargos> {
    return this.recargos.aplicarVencidos();
  }

  /** Borra los datos de las preinscripciones rechazadas hace más de 30 días, en todas las escuelas (#65, RN-27). */
  @Post('preinscripciones-rechazadas')
  @HttpCode(200)
  async borrarRechazadas(): Promise<{ borradas: number }> {
    const [resultado] = await this.baseDeDatos.$queryRaw<{ borradas: number }[]>`select borrar_preinscripciones_rechazadas() as borradas`;
    return { borradas: resultado?.borradas ?? 0 };
  }
}
