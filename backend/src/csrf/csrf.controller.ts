import { Controller, Get, Header, Inject, Req, Res } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { cookieCsrf, crearToken, leerCookieCsrf } from './csrf.js';

const esquemaDeTokenCsrf = z.object({ token: z.string() }).meta({ id: 'TokenCsrf' });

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
    const { nombre, segura } = cookieCsrf(this.configuracion);
    const token = leerCookieCsrf(pedido, nombre) ?? crearToken();
    respuesta.cookie(nombre, token, { httpOnly: true, secure: segura, sameSite: 'lax', path: '/' });
    return { token };
  }
}
