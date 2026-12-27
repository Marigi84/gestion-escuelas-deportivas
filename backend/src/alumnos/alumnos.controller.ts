import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { ApiId, idDeLaRuta } from '../comun/id-de-la-ruta.js';
import { TAMANO_MAXIMO } from '../comun/paginacion.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto } from '../sesion/sesion.guardia.js';
import {
  type Categorias,
  esquemaDeCategorias,
  esquemaDeFichaDeAlumno,
  esquemaDeFiltroDeAlumnos,
  esquemaDeHermano,
  esquemaDeListadoDeAlumnos,
  esquemaDeTutorDelAlumno,
  type FichaDeAlumno,
  type FiltroDeAlumnos,
  type Hermano,
  type ListadoDeAlumnos,
  type TutorDelAlumno,
} from './alumnos.esquemas.js';
import { AlumnosService, NO_EXISTE_EL_ALUMNO } from './alumnos.service.js';
import { FamiliaService } from './familia.service.js';

const aId = idDeLaRuta(NO_EXISTE_EL_ALUMNO);

/** Los alumnos de la escuela activa y su familia (P-04, P-06). */
@Controller('alumnos')
export class AlumnosController {
  constructor(
    private readonly alumnos: AlumnosService,
    private readonly familia: FamiliaService,
  ) {}

  @Get()
  @ApiQuery({ name: 'estado', required: false, enum: ['activo', 'baja'] })
  @ApiQuery({ name: 'categoria', required: false, schema: { type: 'integer' }, description: 'El año de nacimiento.' })
  @ApiQuery({ name: 'texto', required: false, schema: { type: 'string' }, description: 'Nombre, apellido o DNI del alumno o de un tutor.' })
  @ApiQuery({ name: 'pagina', required: false, schema: { type: 'integer', minimum: 0, default: 0 } })
  @ApiQuery({ name: 'tamano', required: false, schema: { type: 'integer', minimum: 1, maximum: TAMANO_MAXIMO, default: 50 } })
  @ApiResponse({ status: 200, description: 'Los alumnos, por apellido y nombre.', standardSchema: esquemaDeListadoDeAlumnos })
  @ApiErrores(400, 401, 403)
  listar(@Contexto() contexto: ContextoDeEscuela, @Query({ schema: esquemaDeFiltroDeAlumnos }) filtro: FiltroDeAlumnos): Promise<ListadoDeAlumnos> {
    return this.alumnos.listar(contexto, filtro);
  }

  @Get(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'La ficha del alumno con su familia, sin datos de salud.', standardSchema: esquemaDeFichaDeAlumno })
  @ApiErrores(401, 403, 404)
  consultar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<FichaDeAlumno> {
    return this.alumnos.consultar(contexto, id);
  }

  /** Antes hay que buscar el DNI con `POST /tutores/busqueda-por-dni`, para saber si ya existe (RN-29). */
  @Post(':id/tutores')
  @ApiId()
  @ApiResponse({ status: 201, description: 'El tutor quedó vinculado.', standardSchema: esquemaDeFichaDeAlumno })
  @ApiErrores(400, 401, 403, 404, 409)
  vincularTutor(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeTutorDelAlumno }) tutor: TutorDelAlumno): Promise<FichaDeAlumno> {
    return this.familia.vincularTutor(contexto, id, tutor);
  }

  @Delete(':id/tutores/:tutorId')
  @ApiId()
  @ApiId('tutorId')
  @ApiResponse({ status: 200, description: 'El tutor quedó desvinculado.', standardSchema: esquemaDeFichaDeAlumno })
  @ApiErrores(401, 403, 404, 422)
  desvincularTutor(
    @Contexto() contexto: ContextoDeEscuela,
    @Param('id', aId) id: bigint,
    @Param('tutorId', idDeLaRuta('Ese tutor no está vinculado al alumno.')) tutorId: bigint,
  ): Promise<FichaDeAlumno> {
    return this.familia.desvincularTutor(contexto, id, tutorId);
  }

  /** Si los dos ya tenían hermanos, las dos familias quedan unidas (RN-06). */
  @Post(':id/hermanos')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'Quedaron en el mismo grupo familiar.', standardSchema: esquemaDeFichaDeAlumno })
  @ApiErrores(400, 401, 403, 404, 409)
  agregarHermano(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeHermano }) { alumnoId }: Hermano): Promise<FichaDeAlumno> {
    return this.familia.agregarHermano(contexto, id, BigInt(alumnoId));
  }

  @Delete(':id/grupo-familiar')
  @ApiId()
  @ApiResponse({ status: 200, description: 'El alumno quedó fuera de su grupo familiar.', standardSchema: esquemaDeFichaDeAlumno })
  @ApiErrores(401, 403, 404, 409)
  salirDelGrupo(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<FichaDeAlumno> {
    return this.familia.salirDelGrupo(contexto, id);
  }
}

/** Las categorías de la escuela, que son los años de nacimiento (RN-36). */
@Controller('categorias')
export class CategoriasController {
  constructor(private readonly alumnos: AlumnosService) {}

  @Get()
  @ApiResponse({ status: 200, description: 'Las categorías, con la cantidad de alumnos activos.', standardSchema: esquemaDeCategorias })
  @ApiErrores(401, 403)
  listar(@Contexto() contexto: ContextoDeEscuela): Promise<Categorias> {
    return this.alumnos.categorias(contexto);
  }
}
