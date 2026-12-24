import { Body, Controller, Post, Res } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto } from '../sesion/sesion.guardia.js';
import {
  type DatosDePago,
  esquemaDeOperacionRegistrada,
  esquemaDePago,
  type OperacionRegistrada,
} from './pagos.esquemas.js';
import { PagosService } from './pagos.service.js';

@Controller('pagos')
export class PagosController {
  constructor(private readonly pagos: PagosService) {}

  /** 201 si registró la operación; 200 si el `operacionId` ya existía y devuelve la guardada. */
  @Post()
  @ApiResponse({ status: 201, description: 'Se registró el pago.', standardSchema: esquemaDeOperacionRegistrada })
  @ApiResponse({ status: 200, description: 'Ya estaba registrado.', standardSchema: esquemaDeOperacionRegistrada })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  async registrar(
    @Contexto() contexto: ContextoDeEscuela,
    @Body({ schema: esquemaDePago }) datos: DatosDePago,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<OperacionRegistrada> {
    const resultado = await this.pagos.registrar(contexto, datos);
    respuesta.status(resultado.repetida ? 200 : 201);
    return resultado;
  }
}
