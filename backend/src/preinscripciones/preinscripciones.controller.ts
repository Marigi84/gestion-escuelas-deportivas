import { Body, Controller, Get, Header, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { ApiId, idDeLaRuta } from '../comun/id-de-la-ruta.js';
import { TAMANO_MAXIMO } from '../comun/paginacion.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto, SesionDelPedido } from '../sesion/sesion.guardia.js';
import { enModoSoporte, type Sesion } from '../sesion/sesiones.service.js';
import { ImportacionService } from './importacion.service.js';
import {
  type Aprobacion,
  type CambioDePlanilla,
  type DatosDePreinscripcion,
  type Duplicados,
  esquemaDeAprobacion,
  esquemaDeCambioDePlanilla,
  esquemaDeDatosDePreinscripcion,
  esquemaDeDuplicados,
  esquemaDeFiltroDePreinscripciones,
  esquemaDeImportacion,
  esquemaDeListadoDePreinscripciones,
  esquemaDePlanilla,
  esquemaDePreinscripcion,
  type FiltroDePreinscripciones,
  type Importacion,
  type ListadoDePreinscripciones,
  type Planilla,
  type Preinscripcion,
} from './preinscripciones.esquemas.js';
import { NO_EXISTE_LA_PREINSCRIPCION, PreinscripcionesService } from './preinscripciones.service.js';
import { ResolucionService } from './resolucion.service.js';

const aId = idDeLaRuta(NO_EXISTE_LA_PREINSCRIPCION);

/** Las preinscripciones que llegan por el formulario (P-03, CU-05). */
@Controller('preinscripciones')
export class PreinscripcionesController {
  constructor(
    private readonly preinscripciones: PreinscripcionesService,
    private readonly importacion: ImportacionService,
    private readonly resolucion: ResolucionService,
  ) {}

  @Get()
  @ApiQuery({ name: 'estado', required: false, enum: ['pendiente', 'aprobada', 'rechazada'], schema: { default: 'pendiente' } })
  @ApiQuery({ name: 'pagina', required: false, schema: { type: 'integer', minimum: 0, default: 0 } })
  @ApiQuery({ name: 'tamano', required: false, schema: { type: 'integer', minimum: 1, maximum: TAMANO_MAXIMO, default: 50 } })
  @ApiResponse({ status: 200, description: 'Las preinscripciones, de la última a la primera, sin datos de salud.', standardSchema: esquemaDeListadoDePreinscripciones })
  @ApiErrores(400, 401, 403)
  listar(
    @Contexto() contexto: ContextoDeEscuela,
    @Query({ schema: esquemaDeFiltroDePreinscripciones }) filtro: FiltroDePreinscripciones,
  ): Promise<ListadoDePreinscripciones> {
    return this.preinscripciones.listar(contexto, filtro);
  }

  /** Las respuestas nuevas quedan pendientes. Una que ya entró no vuelve a entrar. */
  @Post('importacion')
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'Cuántas entraron y cuáles tienen algo para corregir.', standardSchema: esquemaDeImportacion })
  @ApiErrores(401, 403, 409, 422, 503)
  importar(@Contexto() contexto: ContextoDeEscuela): Promise<Importacion> {
    return this.importacion.importar(contexto);
  }

  @Get('planilla')
  @ApiResponse({ status: 200, description: 'La planilla de la escuela y con quién hay que compartirla.', standardSchema: esquemaDePlanilla })
  @ApiErrores(401, 403)
  planilla(@Contexto() contexto: ContextoDeEscuela): Promise<Planilla> {
    return this.importacion.planilla(contexto);
  }

  @Put('planilla')
  @ApiResponse({ status: 200, description: 'La planilla quedó conectada: se pudo leer y tiene las preguntas necesarias.', standardSchema: esquemaDePlanilla })
  @ApiErrores(400, 401, 403, 409, 422, 503)
  conectar(@Contexto() contexto: ContextoDeEscuela, @Body({ schema: esquemaDeCambioDePlanilla }) { enlace }: CambioDePlanilla): Promise<Planilla> {
    return this.importacion.conectar(contexto, enlace);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiId()
  @ApiResponse({ status: 200, description: 'Los datos que cargó la familia.', standardSchema: esquemaDePreinscripcion })
  @ApiErrores(401, 403, 404)
  consultar(@Contexto() contexto: ContextoDeEscuela, @SesionDelPedido() sesion: Sesion, @Param('id', aId) id: bigint): Promise<Preinscripcion> {
    return this.preinscripciones.consultar(contexto, id, !enModoSoporte(sesion));
  }

  @Get(':id/duplicados')
  @ApiId()
  @ApiResponse({ status: 200, description: 'El alumno, los tutores y las otras pendientes con el mismo DNI.', standardSchema: esquemaDeDuplicados })
  @ApiErrores(401, 403, 404)
  duplicados(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<Duplicados> {
    return this.preinscripciones.duplicados(contexto, id);
  }

  @Put(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'La preinscripción corregida, que sigue pendiente.', standardSchema: esquemaDePreinscripcion })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  corregir(
    @Contexto() contexto: ContextoDeEscuela,
    @Param('id', aId) id: bigint,
    @Body({ schema: esquemaDeDatosDePreinscripcion }) datos: DatosDePreinscripcion,
  ): Promise<Preinscripcion> {
    return this.preinscripciones.corregir(contexto, id, datos);
  }

  /** Crea o reactiva al alumno, crea o vincula a sus tutores y borra los datos personales de la preinscripción: todo o nada. */
  @Post(':id/aprobacion')
  @HttpCode(200)
  @ApiId()
  @ApiResponse({ status: 200, description: 'La preinscripción aprobada, sin datos personales y con su alumno.', standardSchema: esquemaDePreinscripcion })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  aprobar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeAprobacion }) aprobacion: Aprobacion): Promise<Preinscripcion> {
    return this.resolucion.aprobar(contexto, id, aprobacion);
  }

  /** No crea ningún alumno. Los datos se borran a los 30 días (RN-27). */
  @Post(':id/rechazo')
  @HttpCode(200)
  @ApiId()
  @ApiResponse({ status: 200, description: 'La preinscripción rechazada.', standardSchema: esquemaDePreinscripcion })
  @ApiErrores(401, 403, 404, 409)
  rechazar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<Preinscripcion> {
    return this.resolucion.rechazar(contexto, id);
  }
}
