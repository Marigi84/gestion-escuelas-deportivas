import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { ApiId, idDeLaRuta } from '../comun/id-de-la-ruta.js';
import { TAMANO_MAXIMO } from '../comun/paginacion.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { esquemaDeMotivo, type Motivo } from '../cuotas/cuotas.esquemas.js';
import { Contexto } from '../sesion/sesion.guardia.js';
import {
  type CambiosDeEvento,
  esquemaDeCambiosDeEvento,
  esquemaDeEvento,
  esquemaDeEventoNuevo,
  esquemaDeFiltroDeEventos,
  esquemaDeFiltroDeInscripciones,
  esquemaDeInscripcion,
  esquemaDeInscripcionNueva,
  esquemaDeListadoDeEventos,
  esquemaDeListadoDeInscripciones,
  type Evento,
  type EventoNuevo,
  type FiltroDeEventos,
  type FiltroDeInscripciones,
  type Inscripcion,
  type InscripcionNueva,
  type ListadoDeEventos,
  type ListadoDeInscripciones,
} from './eventos.esquemas.js';
import { EventosService, NO_EXISTE_EL_EVENTO, NO_EXISTE_LA_INSCRIPCION } from './eventos.service.js';

const aId = idDeLaRuta(NO_EXISTE_EL_EVENTO);

/** Los eventos y sus participantes (P-11 y P-12, CU-13, CU-26). */
@Controller('eventos')
export class EventosController {
  constructor(private readonly eventos: EventosService) {}

  @Get()
  @ApiQuery({ name: 'desde', required: false, schema: { type: 'string' }, description: 'AAAA-MM-DD.' })
  @ApiQuery({ name: 'hasta', required: false, schema: { type: 'string' }, description: 'AAAA-MM-DD.' })
  @ApiQuery({ name: 'pagina', required: false, schema: { type: 'integer', minimum: 0, default: 0 } })
  @ApiQuery({ name: 'tamano', required: false, schema: { type: 'integer', minimum: 1, maximum: TAMANO_MAXIMO, default: 50 } })
  @ApiResponse({ status: 200, description: 'Los eventos, del de fecha más nueva al más viejo.', standardSchema: esquemaDeListadoDeEventos })
  @ApiErrores(400, 401, 403)
  listar(@Contexto() contexto: ContextoDeEscuela, @Query({ schema: esquemaDeFiltroDeEventos }) filtro: FiltroDeEventos): Promise<ListadoDeEventos> {
    return this.eventos.listar(contexto, filtro);
  }

  @Post()
  @ApiResponse({ status: 201, description: 'El evento creado.', standardSchema: esquemaDeEvento })
  @ApiErrores(400, 401, 403)
  crear(@Contexto() contexto: ContextoDeEscuela, @Body({ schema: esquemaDeEventoNuevo }) nuevo: EventoNuevo): Promise<Evento> {
    return this.eventos.crear(contexto, nuevo);
  }

  @Get(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'El evento.', standardSchema: esquemaDeEvento })
  @ApiErrores(401, 403, 404)
  consultar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<Evento> {
    return this.eventos.consultar(contexto, id);
  }

  /** Los ya anotados conservan su precio (RN-56). */
  @Put(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'El evento con los cambios.', standardSchema: esquemaDeEvento })
  @ApiErrores(400, 401, 403, 404, 409)
  modificar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeCambiosDeEvento }) cambios: CambiosDeEvento): Promise<Evento> {
    return this.eventos.modificar(contexto, id, cambios);
  }

  @Get(':id/inscripciones')
  @ApiId()
  @ApiQuery({ name: 'categoria', required: false, schema: { type: 'integer' }, description: 'El año de nacimiento.' })
  @ApiQuery({ name: 'estado', required: false, enum: ['vigente', 'anulada'] })
  @ApiQuery({ name: 'pagina', required: false, schema: { type: 'integer', minimum: 0, default: 0 } })
  @ApiQuery({ name: 'tamano', required: false, schema: { type: 'integer', minimum: 1, maximum: TAMANO_MAXIMO, default: 50 } })
  @ApiResponse({ status: 200, description: 'Los participantes, por apellido y nombre.', standardSchema: esquemaDeListadoDeInscripciones })
  @ApiErrores(400, 401, 403, 404)
  listarInscripciones(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Query({ schema: esquemaDeFiltroDeInscripciones }) filtro: FiltroDeInscripciones): Promise<ListadoDeInscripciones> {
    return this.eventos.listarInscripciones(contexto, id, filtro);
  }

  @Post(':id/inscripciones')
  @ApiId()
  @ApiResponse({ status: 201, description: 'El alumno quedó anotado, con su deuda.', standardSchema: esquemaDeInscripcion })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  anotar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeInscripcionNueva }) { alumnoId }: InscripcionNueva): Promise<Inscripcion> {
    return this.eventos.anotar(contexto, id, BigInt(alumnoId));
  }

  @Post(':id/inscripciones/:inscripcionId/anulacion')
  @ApiId()
  @ApiId('inscripcionId')
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'La inscripción anulada: deja de sumar a la deuda.', standardSchema: esquemaDeInscripcion })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  anular(
    @Contexto() contexto: ContextoDeEscuela,
    @Param('id', aId) id: bigint,
    @Param('inscripcionId', idDeLaRuta(NO_EXISTE_LA_INSCRIPCION)) inscripcionId: bigint,
    @Body({ schema: esquemaDeMotivo }) { motivo }: Motivo,
  ): Promise<Inscripcion> {
    return this.eventos.anular(contexto, id, inscripcionId, motivo);
  }
}
