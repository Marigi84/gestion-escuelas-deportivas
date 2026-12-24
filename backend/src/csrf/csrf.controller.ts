import { Controller, Get, Header, Inject, Req, Res } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { leerTokenDeCookie } from '../comun/cookies.js';
import { SinSesion } from '../sesion/sesion.guardia.js';
import { cookieCsrf, guardarCookieCsrf } from './csrf.js';

const esquemaDeTokenCsrf = z.object({ token: z.string() }).meta({ id: 'TokenCsrf' });

@SinSesion()
@Controller('csrf')
export class CsrfController {
  constructor(@Inject(CONFIGURACION) private readonly configuracion: Configuracion) {}

  /**
   * El token que la aplicación manda en `X-CSRF-Token` con cada pedido que modifica datos. Va en la respuesta
   * porque la aplicación está en otro subdominio y no puede leer la cookie. Si ya había uno, devuelve el mismo,
   * así varias pestañas abiertas comparten el token.
   */
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiResponse({ status: 200, description: 'El token CSRF de este navegador.', standardSchema: esquemaDeTokenCsrf })
  obtener(
    @Req() pedido: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): z.infer<typeof esquemaDeTokenCsrf> {
    const actual = leerTokenDeCookie(pedido, cookieCsrf(this.configuracion).nombre) ?? undefined;
    return { token: guardarCookieCsrf(respuesta, this.configuracion, actual) };
  }
}
