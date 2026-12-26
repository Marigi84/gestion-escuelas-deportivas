import { Body, Controller, Delete, Get, Header, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { leerTokenDeCookie } from '../comun/cookies.js';
import { NoAutenticadoError } from '../comun/errores.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { guardarCookieCsrf } from '../csrf/csrf.js';
import { borrarCookieDeSesion, guardarCookieDeSesion, nombreDeLaCookie } from './cookie-de-sesion.js';
import { IngresoService } from './ingreso.service.js';
import {
  esquemaDeEscuelas,
  esquemaDeIngreso,
  esquemaDeSesion,
  type EscuelasDelAdministrador,
  type Ingreso,
  type SesionActual,
} from './sesion.esquemas.js';
import { CualquierSesion, PermitidoEnSoporte, SesionDelPedido, SinSesion } from './sesion.guardia.js';
import { type Sesion, SesionesService } from './sesiones.service.js';

/** Inicio de sesión, escuela activa y cierre de sesión de administradores y superadministradores (CU-29, ADR-011). */
@CualquierSesion()
@Controller('sesion')
export class SesionController {
  constructor(
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
    private readonly ingreso: IngresoService,
    private readonly sesiones: SesionesService,
  ) {}

  /**
   * Con mail y contraseña, inicia sesión. Con la escuela, la elige o la cambia y necesita una sesión. Los dos casos
   * crean una sesión nueva y renuevan el token CSRF: la aplicación tiene que volver a pedirlo.
   */
  @Post()
  @SinSesion()
  @Header('Cache-Control', 'no-store')
  @ApiResponse({ status: 201, description: 'Se inició la sesión.', standardSchema: esquemaDeSesion })
  @ApiErrores(400, 401, 403, 404)
  async iniciar(
    @Body({ schema: esquemaDeIngreso }) datos: Ingreso,
    @Req() pedido: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<SesionActual> {
    const tokenActual = this.tokenDe(pedido);
    const { token, venceEn } = 'escuela' in datos
      ? await this.elegirEscuela(tokenActual, datos.escuela)
      : await this.ingreso.ingresar(datos.mail, datos.contrasena, tokenActual);
    guardarCookieDeSesion(respuesta, this.configuracion, token, venceEn);
    guardarCookieCsrf(respuesta, this.configuracion);
    const sesion = await this.sesiones.buscar(token);
    if (!sesion) throw new NoAutenticadoError();
    return this.ingreso.consultar(sesion);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiResponse({ status: 200, description: 'La sesión actual.', standardSchema: esquemaDeSesion })
  @ApiErrores(401)
  consultar(@SesionDelPedido() sesion: Sesion): Promise<SesionActual> {
    return this.ingreso.consultar(sesion);
  }

  /** Las escuelas activas donde el administrador tiene permisos. Para el superadministrador, ninguna. */
  @Get('escuelas')
  @ApiResponse({ status: 200, description: 'Las escuelas para elegir.', standardSchema: esquemaDeEscuelas })
  @ApiErrores(401)
  async escuelas(@SesionDelPedido() { usuarioId }: Sesion): Promise<EscuelasDelAdministrador> {
    const escuelas = await this.ingreso.escuelas(usuarioId);
    return { escuelas: escuelas.map(({ codigo, nombre }) => ({ codigo, nombre })) };
  }

  @Delete()
  @PermitidoEnSoporte()
  @HttpCode(204)
  @ApiResponse({ status: 204, description: 'Se cerró la sesión.' })
  @ApiErrores(401, 403)
  async cerrar(
    @SesionDelPedido() sesion: Sesion,
    @Req() pedido: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<void> {
    await this.ingreso.cerrar(sesion, this.tokenDe(pedido) ?? '');
    borrarCookieDeSesion(respuesta, this.configuracion);
    guardarCookieCsrf(respuesta, this.configuracion);
  }

  private async elegirEscuela(token: string | null, codigo: string): ReturnType<IngresoService['elegirEscuela']> {
    const sesion = token === null ? null : await this.sesiones.buscar(token);
    if (token === null || !sesion) throw new NoAutenticadoError();
    return this.ingreso.elegirEscuela(sesion, token, codigo);
  }

  private tokenDe(pedido: Request): string | null {
    return leerTokenDeCookie(pedido, nombreDeLaCookie(this.configuracion));
  }
}
