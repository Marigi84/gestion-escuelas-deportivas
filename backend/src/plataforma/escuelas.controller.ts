import { Body, Controller, Get, HttpCode, Param, type PipeTransform, Post, Put, Query } from '@nestjs/common';
import { ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { NoEncontradoError } from '../comun/errores.js';
import { TAMANO_MAXIMO } from '../comun/paginacion.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { SesionDelPedido, SoloRol } from '../sesion/sesion.guardia.js';
import type { Sesion } from '../sesion/sesiones.service.js';
import {
  type CambiosDeEscuela,
  type DetalleDeEscuela,
  type EscuelaCreada,
  type EscuelaNueva,
  esquemaDeCambiosDeEscuela,
  esquemaDeDetalleDeEscuela,
  esquemaDeEscuelaCreada,
  esquemaDeEscuelaNueva,
  esquemaDeFiltroDeEscuelas,
  esquemaDeListadoDeEscuelas,
  type FiltroDeEscuelas,
  type ListadoDeEscuelas,
} from './escuelas.esquemas.js';
import { EscuelasService } from './escuelas.service.js';

/** El identificador de la dirección. Si no puede ser uno, no existe. */
const aId: PipeTransform<string, bigint> = {
  transform: (texto) => {
    if (!/^[1-9]\d{0,17}$/.test(texto)) throw new NoEncontradoError('No existe esa escuela.');
    return BigInt(texto);
  },
};

/** Los identificadores viajan como texto (ADR-014). */
const ApiId = (): MethodDecorator => ApiParam({ name: 'id', schema: { type: 'string' } });

/** Gestión de las escuelas de la plataforma (CU-22). Solo el superadministrador. */
@SoloRol('superadmin')
@Controller('plataforma/escuelas')
export class EscuelasController {
  constructor(private readonly escuelas: EscuelasService) {}

  @Get()
  @ApiQuery({ name: 'estado', required: false, enum: ['activa', 'baja'] })
  @ApiQuery({ name: 'pagina', required: false, schema: { type: 'integer', minimum: 0, default: 0 } })
  @ApiQuery({ name: 'tamano', required: false, schema: { type: 'integer', minimum: 1, maximum: TAMANO_MAXIMO, default: 50 } })
  @ApiResponse({ status: 200, description: 'Las escuelas, por nombre.', standardSchema: esquemaDeListadoDeEscuelas })
  @ApiErrores(400, 401, 403)
  listar(@Query({ schema: esquemaDeFiltroDeEscuelas }) filtro: FiltroDeEscuelas): Promise<ListadoDeEscuelas> {
    return this.escuelas.listar(filtro);
  }

  /** Crea la escuela con su primer administrador y le envía la invitación, que vence en 48 horas (RN-38, RN-41). */
  @Post()
  @ApiResponse({ status: 201, description: 'La escuela creada.', standardSchema: esquemaDeEscuelaCreada })
  @ApiErrores(400, 401, 403, 409)
  crear(@SesionDelPedido() { usuarioId }: Sesion, @Body({ schema: esquemaDeEscuelaNueva }) datos: EscuelaNueva): Promise<EscuelaCreada> {
    return this.escuelas.crear(usuarioId, datos);
  }

  @Get(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'Los datos de la escuela.', standardSchema: esquemaDeDetalleDeEscuela })
  @ApiErrores(401, 403, 404)
  consultar(@Param('id', aId) id: bigint): Promise<DetalleDeEscuela> {
    return this.escuelas.consultar(id);
  }

  @Put(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'La escuela con los cambios.', standardSchema: esquemaDeDetalleDeEscuela })
  @ApiErrores(400, 401, 403, 404)
  modificar(
    @SesionDelPedido() { usuarioId }: Sesion,
    @Param('id', aId) id: bigint,
    @Body({ schema: esquemaDeCambiosDeEscuela }) cambios: CambiosDeEscuela,
  ): Promise<DetalleDeEscuela> {
    return this.escuelas.modificar(usuarioId, id, cambios);
  }

  /** Cierra las sesiones de la escuela y empieza el plazo de 6 meses (RN-42). */
  @Post(':id/baja')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'La escuela dada de baja, con la fecha límite para reactivarla.', standardSchema: esquemaDeDetalleDeEscuela })
  @ApiErrores(401, 403, 404, 409)
  darDeBaja(@SesionDelPedido() { usuarioId }: Sesion, @Param('id', aId) id: bigint): Promise<DetalleDeEscuela> {
    return this.escuelas.darDeBaja(usuarioId, id);
  }

  @Post(':id/reactivacion')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'La escuela activa otra vez, con sus datos.', standardSchema: esquemaDeDetalleDeEscuela })
  @ApiErrores(401, 403, 404, 409, 422)
  reactivar(@SesionDelPedido() { usuarioId }: Sesion, @Param('id', aId) id: bigint): Promise<DetalleDeEscuela> {
    return this.escuelas.reactivar(usuarioId, id);
  }
}
