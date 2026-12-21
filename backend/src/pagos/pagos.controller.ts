import { BadRequestException, Body, Controller, Inject, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { contextoProvisorio } from '../comun/sesion-provisoria.js';
import { esquemaDePago } from './pagos.esquemas.js';
import { type OperacionRegistrada, PagosService } from './pagos.service.js';

@Controller('pagos')
export class PagosController {
  constructor(
    private readonly pagos: PagosService,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
  ) {}

  /** 201 si registró la operación; 200 si el `operacionId` ya existía y devuelve la guardada. */
  @Post()
  async registrar(
    @Body() cuerpo: unknown,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<OperacionRegistrada> {
    const contexto = contextoProvisorio(this.configuracion);
    const analisis = esquemaDePago.safeParse(cuerpo);
    if (!analisis.success) {
      throw new BadRequestException(analisis.error.issues.map((p) => `${p.path.join('.')}: ${p.message}`).join(' '));
    }
    const resultado = await this.pagos.registrar(contexto, analisis.data);
    respuesta.status(resultado.repetida ? 200 : 201);
    return resultado;
  }
}
