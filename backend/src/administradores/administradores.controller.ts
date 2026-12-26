import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { ApiId, idDeLaRuta } from '../comun/id-de-la-ruta.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto, SesionDelPedido, SoloRol } from '../sesion/sesion.guardia.js';
import type { Sesion } from '../sesion/sesiones.service.js';
import {
  type AdministradorNuevo,
  type Administradores,
  type AltaDeAdministrador,
  esquemaDeAdministradores,
  esquemaDeAdministradorNuevo,
  esquemaDeAltaDeAdministrador,
} from './administradores.esquemas.js';
import { AdministradoresService } from './administradores.service.js';

const idDeAdministrador = idDeLaRuta('No existe ese administrador.');

/** Los administradores de la escuela activa (CU-21, P-21, RN-38). */
@Controller('administradores')
export class AdministradoresController {
  constructor(private readonly administradores: AdministradoresService) {}

  @Get()
  @ApiResponse({ status: 200, description: 'Los administradores de la escuela, con los dados de baja al final.', standardSchema: esquemaDeAdministradores })
  @ApiErrores(401, 403)
  listar(@Contexto() contexto: ContextoDeEscuela): Promise<Administradores> {
    return this.administradores.listar(contexto);
  }

  /** Si la persona no tiene cuenta, le envía una invitación que vence en 48 horas. */
  @Post()
  @ApiResponse({ status: 201, description: 'Quedó dado de alta.', standardSchema: esquemaDeAltaDeAdministrador })
  @ApiErrores(400, 401, 403, 409)
  agregar(@Contexto() contexto: ContextoDeEscuela, @Body({ schema: esquemaDeAdministradorNuevo }) datos: AdministradorNuevo): Promise<AltaDeAdministrador> {
    return this.administradores.agregar(contexto, datos);
  }

  /** La invitación anterior deja de servir. Se envían 3 por hora como máximo a cada persona. */
  @Post(':id/invitacion')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'Se envió otra invitación.', standardSchema: esquemaDeAdministradores })
  @ApiErrores(401, 403, 404, 409, 422, 503)
  reenviarInvitacion(@Contexto() contexto: ContextoDeEscuela, @Param('id', idDeAdministrador) id: bigint): Promise<Administradores> {
    return this.administradores.reenviarInvitacion(contexto, id);
  }

  /** Cierra sus sesiones en esta escuela. Conserva el acceso a las demás. */
  @Post(':id/baja')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'Quedó dado de baja.', standardSchema: esquemaDeAdministradores })
  @ApiErrores(401, 403, 404, 409, 422)
  darDeBaja(@Contexto() contexto: ContextoDeEscuela, @Param('id', idDeAdministrador) id: bigint): Promise<Administradores> {
    return this.administradores.darDeBaja(contexto, id);
  }
}

/** Los administradores de cualquier escuela, vistos desde la plataforma (RN-43, P-28). */
@SoloRol('superadmin')
@Controller('plataforma/escuelas/:id/administradores')
export class AdministradoresDeEscuelaController {
  constructor(private readonly administradores: AdministradoresService) {}

  @Get()
  @ApiId()
  @ApiResponse({ status: 200, description: 'Los administradores de la escuela.', standardSchema: esquemaDeAdministradores })
  @ApiErrores(401, 403, 404)
  listar(@SesionDelPedido() { usuarioId }: Sesion, @Param('id', idDeLaRuta('No existe esa escuela.')) escuelaId: bigint): Promise<Administradores> {
    return this.administradores.listar({ escuelaId, usuarioId });
  }

  @Post()
  @ApiId()
  @ApiResponse({ status: 201, description: 'Quedó dado de alta.', standardSchema: esquemaDeAltaDeAdministrador })
  @ApiErrores(400, 401, 403, 404, 409)
  agregar(
    @SesionDelPedido() { usuarioId }: Sesion,
    @Param('id', idDeLaRuta('No existe esa escuela.')) escuelaId: bigint,
    @Body({ schema: esquemaDeAdministradorNuevo }) datos: AdministradorNuevo,
  ): Promise<AltaDeAdministrador> {
    return this.administradores.agregar({ escuelaId, usuarioId }, datos);
  }
}
