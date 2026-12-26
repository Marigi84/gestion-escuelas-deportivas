import { Controller, Delete, Get, Header, Inject, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { leerTokenDeCookie } from '../comun/cookies.js';
import { NoAutenticadoError } from '../comun/errores.js';
import { ApiId, idDeLaRuta } from '../comun/id-de-la-ruta.js';
import { TAMANO_MAXIMO } from '../comun/paginacion.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { guardarCookieCsrf } from '../csrf/csrf.js';
import { guardarCookieDeSesion, nombreDeLaCookie } from '../sesion/cookie-de-sesion.js';
import { IngresoService } from '../sesion/ingreso.service.js';
import { esquemaDeSesion, type SesionActual } from '../sesion/sesion.esquemas.js';
import { PermitidoEnSoporte, SesionDelPedido, SoloRol } from '../sesion/sesion.guardia.js';
import { type Sesion, type SesionCreada, SesionesService } from '../sesion/sesiones.service.js';
import { type AccesosDeSoporte, esquemaDeAccesosDeSoporte, esquemaDePaginacion, type Paginacion } from './soporte.esquemas.js';
import { SoporteService } from './soporte.service.js';

/** Modo soporte (CU-23, RN-43). Solo el superadministrador. */
@SoloRol('superadmin')
@Controller('plataforma')
export class SoporteController {
  constructor(
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
    private readonly soporte: SoporteService,
    private readonly ingreso: IngresoService,
    private readonly sesiones: SesionesService,
  ) {}

  /**
   * Registra el acceso y crea una sesión con esa escuela activa, que solo puede consultar. Renueva el token CSRF: la
   * aplicación tiene que volver a pedirlo.
   */
  @Post('escuelas/:id/soporte')
  @ApiId()
  @Header('Cache-Control', 'no-store')
  @ApiResponse({ status: 201, description: 'La sesión, en modo soporte.', standardSchema: esquemaDeSesion })
  @ApiErrores(401, 403, 404, 409)
  entrar(
    @SesionDelPedido() sesion: Sesion,
    @Param('id', idDeLaRuta('No existe esa escuela.')) id: bigint,
    @Req() pedido: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<SesionActual> {
    return this.cambiarSesion(pedido, respuesta, (token) => this.soporte.entrar(sesion, token, id));
  }

  /** Vuelve a la plataforma y registra la salida. También renueva el token CSRF. */
  @Delete('soporte')
  @PermitidoEnSoporte()
  @Header('Cache-Control', 'no-store')
  @ApiResponse({ status: 200, description: 'La sesión, otra vez en la plataforma.', standardSchema: esquemaDeSesion })
  @ApiErrores(401, 403, 409)
  salir(@SesionDelPedido() sesion: Sesion, @Req() pedido: Request, @Res({ passthrough: true }) respuesta: Response): Promise<SesionActual> {
    return this.cambiarSesion(pedido, respuesta, (token) => this.soporte.salir(sesion, token));
  }

  @Get('accesos-soporte')
  @ApiQuery({ name: 'pagina', required: false, schema: { type: 'integer', minimum: 0, default: 0 } })
  @ApiQuery({ name: 'tamano', required: false, schema: { type: 'integer', minimum: 1, maximum: TAMANO_MAXIMO, default: 50 } })
  @ApiResponse({ status: 200, description: 'Los accesos, del más nuevo al más viejo.', standardSchema: esquemaDeAccesosDeSoporte })
  @ApiErrores(400, 401, 403)
  listar(@SesionDelPedido() { usuarioId }: Sesion, @Query({ schema: esquemaDePaginacion }) paginacion: Paginacion): Promise<AccesosDeSoporte> {
    return this.soporte.listar(usuarioId, paginacion);
  }

  private async cambiarSesion(pedido: Request, respuesta: Response, cambiar: (token: string) => Promise<SesionCreada>): Promise<SesionActual> {
    const { token, venceEn } = await cambiar(leerTokenDeCookie(pedido, nombreDeLaCookie(this.configuracion)) ?? '');
    guardarCookieDeSesion(respuesta, this.configuracion, token, venceEn);
    guardarCookieCsrf(respuesta, this.configuracion);
    const sesion = await this.sesiones.buscar(token);
    if (!sesion) throw new NoAutenticadoError();
    return this.ingreso.consultar(sesion);
  }
}
