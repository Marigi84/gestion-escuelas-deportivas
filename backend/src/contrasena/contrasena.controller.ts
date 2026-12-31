import { Body, Controller, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ApiErrores } from '../contrato/api-errores.js';
import { CualquierSesion, SesionDelPedido, SinSesion } from '../sesion/sesion.guardia.js';
import type { Sesion } from '../sesion/sesiones.service.js';
import {
  type CambioDeContrasena,
  type ContrasenaNueva,
  esquemaDeCambioDeContrasena,
  esquemaDeContrasenaNueva,
  esquemaDePedidoDeEnlace,
  type PedidoDeEnlace,
} from './contrasena.esquemas.js';
import { ContrasenasService } from './contrasenas.service.js';

/** Contraseña olvidada, con un enlace por mail (CU-29, RN-47). La invitación usa el mismo enlace (RN-38). */
@SinSesion()
@Controller('publico/restablecimientos-contrasena')
export class RestablecimientosController {
  constructor(private readonly contrasenas: ContrasenasService) {}

  /** Responde lo mismo exista o no el mail. Se envían 3 enlaces por hora como máximo a cada cuenta. */
  @Post()
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'Si el mail tiene una cuenta, se le envió un enlace que vence en 1 hora.' })
  @ApiErrores(400, 403)
  pedir(@Body({ schema: esquemaDePedidoDeEnlace }) { mail }: PedidoDeEnlace): Promise<void> {
    return this.contrasenas.pedirEnlace(mail);
  }

  /** Cierra todas las sesiones de la persona. Después tiene que ingresar con la contraseña nueva. */
  @Put(':token')
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'La contraseña quedó cambiada y el enlace ya no sirve.' })
  @ApiErrores(400, 403, 404, 422)
  usar(@Param('token') token: string, @Body({ schema: esquemaDeContrasenaNueva }) { contrasena }: ContrasenaNueva): Promise<void> {
    return this.contrasenas.usarEnlace(token, contrasena);
  }
}

/** Cambio de la contraseña propia, voluntario u obligatorio (RN-47). */
@CualquierSesion()
@Controller('sesion/contrasena')
export class ContrasenaPropiaController {
  constructor(private readonly contrasenas: ContrasenasService) {}

  /** La sesión actual sigue abierta; las demás de la persona se cierran. */
  @Put()
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'La contraseña quedó cambiada.' })
  @ApiErrores(400, 401, 403, 422)
  cambiar(
    @SesionDelPedido() sesion: Sesion,
    @Body({ schema: esquemaDeCambioDeContrasena }) { actual, nueva }: CambioDeContrasena,
  ): Promise<void> {
    return this.contrasenas.cambiar(sesion, actual, nueva);
  }
}
