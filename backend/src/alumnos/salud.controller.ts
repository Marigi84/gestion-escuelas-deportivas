import { BadRequestException, Body, Controller, Delete, Get, Header, Param, Put, UploadedFile } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { CargaDeArchivo } from '../archivos/carga-de-archivo.js';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { ApiId, idDeLaRuta } from '../comun/id-de-la-ruta.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto, ProhibidoEnSoporte } from '../sesion/sesion.guardia.js';
import { NO_EXISTE_EL_ALUMNO } from './alumnos.service.js';
import {
  type CambiosDeSalud,
  type EnlaceAlApto,
  esquemaDeCambiosDeSalud,
  esquemaDeEnlaceAlApto,
  esquemaDeSaludDelAlumno,
  type SaludDelAlumno,
} from './salud.esquemas.js';
import { SaludDelAlumnoService, TAMANO_MAXIMO_DEL_APTO } from './salud.service.js';

const aId = idDeLaRuta(NO_EXISTE_EL_ALUMNO);

/** Los datos de salud de un alumno: solo para los administradores de su escuela (RN-26, RNF-10). */
@ProhibidoEnSoporte()
@Controller('alumnos/:id/salud')
export class SaludDelAlumnoController {
  constructor(private readonly salud: SaludDelAlumnoService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiId()
  @ApiResponse({ status: 200, description: 'Alergias, condiciones médicas y si tiene un apto médico cargado.', standardSchema: esquemaDeSaludDelAlumno })
  @ApiErrores(401, 403, 404)
  consultar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<SaludDelAlumno> {
    return this.salud.consultar(contexto, id);
  }

  @Put()
  @ApiId()
  @ApiResponse({ status: 200, description: 'Los datos con los cambios.', standardSchema: esquemaDeSaludDelAlumno })
  @ApiErrores(400, 401, 403, 404)
  modificar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeCambiosDeSalud }) cambios: CambiosDeSalud): Promise<SaludDelAlumno> {
    return this.salud.modificar(contexto, id, cambios);
  }

  /** Un PDF, JPG o PNG de hasta 4 MB. El anterior se borra. */
  @Put('apto-medico')
  @CargaDeArchivo(TAMANO_MAXIMO_DEL_APTO, 'El apto médico pesa más de 4 MB. Elegí un archivo más chico.')
  @ApiId()
  @ApiResponse({ status: 200, description: 'El apto médico quedó cargado.', standardSchema: esquemaDeSaludDelAlumno })
  @ApiErrores(400, 401, 403, 404, 413, 503)
  cargarApto(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @UploadedFile() archivo?: { buffer: Buffer }): Promise<SaludDelAlumno> {
    if (!archivo) throw new BadRequestException('Falta el archivo del apto médico.');
    return this.salud.cargarApto(contexto, id, archivo.buffer);
  }

  @Get('apto-medico')
  @Header('Cache-Control', 'no-store')
  @ApiId()
  @ApiResponse({ status: 200, description: 'Un enlace al archivo, que vence a los 5 minutos.', standardSchema: esquemaDeEnlaceAlApto })
  @ApiErrores(401, 403, 404, 503)
  enlaceAlApto(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<EnlaceAlApto> {
    return this.salud.enlaceAlApto(contexto, id);
  }

  @Delete('apto-medico')
  @ApiId()
  @ApiResponse({ status: 200, description: 'El apto médico quedó borrado.', standardSchema: esquemaDeSaludDelAlumno })
  @ApiErrores(401, 403, 404, 503)
  borrarApto(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<SaludDelAlumno> {
    return this.salud.borrarApto(contexto, id);
  }
}
