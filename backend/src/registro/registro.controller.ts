import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ApiErrores } from '../contrato/api-errores.js';
import { SinSesion } from '../sesion/sesion.guardia.js';
import { type EstadoDelRegistro, esquemaDeEstadoDelRegistro, esquemaDeRegistro, type RegistroDeEscuela } from './registro.esquemas.js';
import { RegistroService } from './registro.service.js';

/** Una escuela se registra sola (CU-22, RN-41). */
@SinSesion()
@Controller('publico')
export class RegistroController {
  constructor(private readonly registro: RegistroService) {}

  @Get('registro')
  @ApiResponse({ status: 200, description: 'Si el registro está abierto.', standardSchema: esquemaDeEstadoDelRegistro })
  consultar(): EstadoDelRegistro {
    return { abierto: this.registro.abierto };
  }

  /**
   * Responde lo mismo exista o no el mail. Si es nuevo, crea la escuela y le envía un enlace de 48 horas: hasta usarlo
   * para confirmar el mail y elegir la contraseña no puede entrar. Si ya tiene cuenta, se le avisa por mail.
   */
  @Post('escuelas')
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'Se envió un mail a esa dirección con el paso siguiente.' })
  @ApiErrores(400, 403, 503)
  registrar(@Body({ schema: esquemaDeRegistro }) datos: RegistroDeEscuela): Promise<void> {
    return this.registro.registrar(datos);
  }
}
