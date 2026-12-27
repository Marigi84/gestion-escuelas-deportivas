import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { ApiId, idDeLaRuta } from '../comun/id-de-la-ruta.js';
import { TAMANO_MAXIMO } from '../comun/paginacion.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto } from '../sesion/sesion.guardia.js';
import {
  type AltaDeAlumno,
  type AlumnoEncontrado,
  type BajaDeAlumno,
  type BusquedaDeAlumno,
  type CambiosDeAlumno,
  type Categorias,
  esquemaDeAltaDeAlumno,
  esquemaDeAlumnoEncontrado,
  esquemaDeBajaDeAlumno,
  esquemaDeBusquedaDeAlumno,
  esquemaDeCambiosDeAlumno,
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
import { AltasYBajasService } from './altas-y-bajas.service.js';
import { FamiliaService } from './familia.service.js';

const aId = idDeLaRuta(NO_EXISTE_EL_ALUMNO);

/** Los alumnos de la escuela activa y su familia (P-04, P-06). */
@Controller('alumnos')
export class AlumnosController {
  constructor(
    private readonly alumnos: AlumnosService,
    private readonly familia: FamiliaService,
    private readonly altasYBajas: AltasYBajasService,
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

  /** El alta directa (RN-28): se crea todo junto o nada. */
  @Post()
  @ApiResponse({ status: 201, description: 'El alumno quedó activo desde hoy.', standardSchema: esquemaDeFichaDeAlumno })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  darDeAlta(@Contexto() contexto: ContextoDeEscuela, @Body({ schema: esquemaDeAltaDeAlumno }) alta: AltaDeAlumno): Promise<FichaDeAlumno> {
    return this.altasYBajas.darDeAlta(contexto, alta);
  }

  /** Dice si ya hay un alumno con ese DNI en la escuela. Es un POST para que el DNI no quede en la dirección. */
  @Post('busqueda-por-dni')
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'Quién es, para no cargarlo dos veces.', standardSchema: esquemaDeAlumnoEncontrado })
  @ApiErrores(400, 401, 403)
  identificar(@Contexto() contexto: ContextoDeEscuela, @Body({ schema: esquemaDeBusquedaDeAlumno }) { dni }: BusquedaDeAlumno): Promise<AlumnoEncontrado> {
    return this.alumnos.identificar(contexto, dni);
  }

  @Get(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'La ficha del alumno con su familia, sin datos de salud.', standardSchema: esquemaDeFichaDeAlumno })
  @ApiErrores(401, 403, 404)
  consultar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<FichaDeAlumno> {
    return this.alumnos.consultar(contexto, id);
  }

  @Put(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'La ficha con los cambios.', standardSchema: esquemaDeFichaDeAlumno })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  modificar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeCambiosDeAlumno }) cambios: CambiosDeAlumno): Promise<FichaDeAlumno> {
    return this.altasYBajas.modificar(contexto, id, cambios);
  }

  @Post(':id/baja')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'El alumno quedó dado de baja desde hoy, con su deuda y su historial.', standardSchema: esquemaDeFichaDeAlumno })
  @ApiErrores(400, 401, 403, 404, 409)
  darDeBaja(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeBajaDeAlumno }) { motivo }: BajaDeAlumno): Promise<FichaDeAlumno> {
    return this.altasYBajas.darDeBaja(contexto, id, motivo);
  }

  @Post(':id/reactivacion')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'El alumno está activo otra vez, con sus datos y la deuda anterior.', standardSchema: esquemaDeFichaDeAlumno })
  @ApiErrores(401, 403, 404, 409)
  reactivar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<FichaDeAlumno> {
    return this.altasYBajas.reactivar(contexto, id);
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
