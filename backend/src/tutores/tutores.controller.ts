import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { ApiId, idDeLaRuta } from '../comun/id-de-la-ruta.js';
import { TAMANO_MAXIMO } from '../comun/paginacion.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto } from '../sesion/sesion.guardia.js';
import {
  type BusquedaPorDni,
  type CambiosDeTutor,
  esquemaDeBusquedaPorDni,
  esquemaDeCambiosDeTutor,
  esquemaDeFichaDeTutor,
  esquemaDeFiltroDeTutores,
  esquemaDeIdentidadDeTutor,
  esquemaDeListadoDeTutores,
  type FichaDeTutor,
  type FiltroDeTutores,
  type IdentidadDeTutor,
  type ListadoDeTutores,
} from './tutores.esquemas.js';
import { NO_EXISTE_EL_TUTOR, TutoresService } from './tutores.service.js';

const aId = idDeLaRuta(NO_EXISTE_EL_TUTOR);

/** Los tutores de los alumnos de la escuela activa (P-07). Se agregan desde la ficha de cada alumno. */
@Controller('tutores')
export class TutoresController {
  constructor(private readonly tutores: TutoresService) {}

  @Get()
  @ApiQuery({ name: 'texto', required: false, schema: { type: 'string' }, description: 'Nombre, apellido o DNI del tutor o de un alumno.' })
  @ApiQuery({ name: 'pagina', required: false, schema: { type: 'integer', minimum: 0, default: 0 } })
  @ApiQuery({ name: 'tamano', required: false, schema: { type: 'integer', minimum: 1, maximum: TAMANO_MAXIMO, default: 50 } })
  @ApiResponse({ status: 200, description: 'Los tutores, por apellido y nombre.', standardSchema: esquemaDeListadoDeTutores })
  @ApiErrores(400, 401, 403)
  listar(@Contexto() contexto: ContextoDeEscuela, @Query({ schema: esquemaDeFiltroDeTutores }) filtro: FiltroDeTutores): Promise<ListadoDeTutores> {
    return this.tutores.listar(contexto, filtro);
  }

  /** Dice si ya hay un tutor con ese DNI en la plataforma. Es un POST para que el DNI no quede en la dirección. */
  @Post('busqueda-por-dni')
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'Quién es, para confirmarlo antes de vincularlo.', standardSchema: esquemaDeIdentidadDeTutor })
  @ApiErrores(400, 401, 403)
  identificar(@Contexto() contexto: ContextoDeEscuela, @Body({ schema: esquemaDeBusquedaPorDni }) { dni }: BusquedaPorDni): Promise<IdentidadDeTutor> {
    return this.tutores.identificar(contexto, dni);
  }

  @Get(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'El tutor, con sus alumnos en la escuela.', standardSchema: esquemaDeFichaDeTutor })
  @ApiErrores(401, 403, 404)
  consultar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<FichaDeTutor> {
    return this.tutores.consultar(contexto, id);
  }

  /** Corrige sus datos. Como es una sola persona en toda la plataforma, el cambio vale en todas sus escuelas (RN-45). */
  @Put(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'El tutor con los cambios.', standardSchema: esquemaDeFichaDeTutor })
  @ApiErrores(400, 401, 403, 404)
  modificar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeCambiosDeTutor }) cambios: CambiosDeTutor): Promise<FichaDeTutor> {
    return this.tutores.modificar(contexto, id, cambios);
  }
}
