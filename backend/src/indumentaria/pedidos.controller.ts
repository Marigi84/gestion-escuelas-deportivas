import { Body, Controller, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { ApiId, idDeLaRuta } from '../comun/id-de-la-ruta.js';
import { TAMANO_MAXIMO } from '../comun/paginacion.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { esquemaDeMotivo, type Motivo } from '../cuotas/cuotas.esquemas.js';
import { Contexto } from '../sesion/sesion.guardia.js';
import {
  esquemaDeFiltroDePedidos,
  esquemaDeListadoDePedidos,
  esquemaDePedido,
  esquemaDePedidoNuevo,
  type FiltroDePedidos,
  type ListadoDePedidos,
  type Pedido,
  type PedidoNuevo,
} from './pedidos.esquemas.js';
import { NO_EXISTE_EL_PEDIDO, PedidosService } from './pedidos.service.js';

const aId = idDeLaRuta(NO_EXISTE_EL_PEDIDO);

/** Los pedidos de indumentaria (P-13, CU-14, CU-27). */
@Controller('pedidos-indumentaria')
export class PedidosController {
  constructor(private readonly pedidos: PedidosService) {}

  @Get()
  @ApiQuery({ name: 'texto', required: false, schema: { type: 'string' }, description: 'Nombre, apellido o DNI del alumno.' })
  @ApiQuery({ name: 'desde', required: false, schema: { type: 'string' }, description: 'AAAA-MM-DD.' })
  @ApiQuery({ name: 'hasta', required: false, schema: { type: 'string' }, description: 'AAAA-MM-DD.' })
  @ApiQuery({ name: 'categoria', required: false, schema: { type: 'integer' }, description: 'El año de nacimiento.' })
  @ApiQuery({ name: 'pagina', required: false, schema: { type: 'integer', minimum: 0, default: 0 } })
  @ApiQuery({ name: 'tamano', required: false, schema: { type: 'integer', minimum: 1, maximum: TAMANO_MAXIMO, default: 50 } })
  @ApiResponse({ status: 200, description: 'Los pedidos, del más nuevo al más viejo.', standardSchema: esquemaDeListadoDePedidos })
  @ApiErrores(400, 401, 403)
  listar(@Contexto() contexto: ContextoDeEscuela, @Query({ schema: esquemaDeFiltroDePedidos }) filtro: FiltroDePedidos): Promise<ListadoDePedidos> {
    return this.pedidos.listar(contexto, filtro);
  }

  /** 201 si lo registró; 200 si la `clave` ya existía y devuelve el guardado. */
  @Post()
  @ApiResponse({ status: 201, description: 'El pedido registrado, con su deuda.', standardSchema: esquemaDePedido })
  @ApiResponse({ status: 200, description: 'Ya estaba registrado.', standardSchema: esquemaDePedido })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  async registrar(
    @Contexto() contexto: ContextoDeEscuela,
    @Body({ schema: esquemaDePedidoNuevo }) nuevo: PedidoNuevo,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<Pedido> {
    const { pedido, repetido } = await this.pedidos.registrar(contexto, nuevo);
    respuesta.status(repetido ? 200 : 201);
    return pedido;
  }

  @Get(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'El pedido con sus pagos.', standardSchema: esquemaDePedido })
  @ApiErrores(401, 403, 404)
  consultar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<Pedido> {
    return this.pedidos.consultar(contexto, id);
  }

  @Post(':id/anulacion')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'El pedido anulado: deja de sumar a la deuda.', standardSchema: esquemaDePedido })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  anular(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeMotivo }) { motivo }: Motivo): Promise<Pedido> {
    return this.pedidos.anular(contexto, id, motivo);
  }
}
