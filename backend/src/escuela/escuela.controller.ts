import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  PayloadTooLargeException,
  Put,
  Res,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseInterceptors,
  type ArgumentsHost,
  Catch,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { FiltroDeErrores } from '../comun/filtro-de-errores.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto, SinSesion } from '../sesion/sesion.guardia.js';
import { EscudoService, TAMANO_MAXIMO_DEL_ESCUDO } from './escudo.service.js';
import {
  type DatosDeEscuela,
  type Disciplinas,
  type DisciplinasElegidas,
  type Escuela,
  esquemaDeDatosDeEscuela,
  esquemaDeDisciplinas,
  esquemaDeDisciplinasElegidas,
  esquemaDeEscuela,
  esquemaDeFormasDePago,
  esquemaDeHabilitacion,
  esquemaDeReglasDeCobro,
  type FormasDePago,
  type Habilitacion,
  type ReglasDeCobro,
} from './escuela.esquemas.js';
import { EscuelaService } from './escuela.service.js';

const esquemaDeEscudo = z.object({ escudo: z.string().nullable() }).meta({ id: 'Escudo' });

/** Pone en castellano el error que da el servidor cuando el archivo pasa del máximo. */
@Catch(PayloadTooLargeException)
class FiltroDeTamano extends FiltroDeErrores {
  override catch(_: PayloadTooLargeException, host: ArgumentsHost): void {
    super.catch(new PayloadTooLargeException('El escudo pesa más de 2 MB. Elegí una imagen más chica.'), host);
  }
}

/** Configuración de la escuela activa (CU-21, P-20). */
@Controller()
export class EscuelaController {
  constructor(
    private readonly escuela: EscuelaService,
    private readonly escudo: EscudoService,
  ) {}

  @Get('escuela')
  @ApiResponse({ status: 200, description: 'Los datos y la configuración de la escuela activa.', standardSchema: esquemaDeEscuela })
  @ApiErrores(401, 403)
  consultar(@Contexto() contexto: ContextoDeEscuela): Promise<Escuela> {
    return this.escuela.consultar(contexto);
  }

  @Put('escuela')
  @ApiResponse({ status: 200, description: 'La escuela con los cambios.', standardSchema: esquemaDeEscuela })
  @ApiErrores(400, 401, 403)
  modificarDatos(@Contexto() contexto: ContextoDeEscuela, @Body({ schema: esquemaDeDatosDeEscuela }) datos: DatosDeEscuela): Promise<Escuela> {
    return this.escuela.modificarDatos(contexto, datos);
  }

  @Put('escuela/cobro')
  @ApiResponse({ status: 200, description: 'La escuela con los cambios.', standardSchema: esquemaDeEscuela })
  @ApiErrores(400, 401, 403, 422)
  modificarCobro(@Contexto() contexto: ContextoDeEscuela, @Body({ schema: esquemaDeReglasDeCobro }) reglas: ReglasDeCobro): Promise<Escuela> {
    return this.escuela.modificarCobro(contexto, reglas);
  }

  /** Un JPG o PNG de hasta 2 MB. El anterior se borra. */
  @Put('escuela/logo')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: TAMANO_MAXIMO_DEL_ESCUDO, files: 1 } }))
  @UseFilters(FiltroDeTamano)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['archivo'], properties: { archivo: { type: 'string', format: 'binary' } } } })
  @ApiResponse({ status: 200, description: 'La dirección del escudo nuevo.', standardSchema: esquemaDeEscudo })
  @ApiErrores(400, 401, 403, 413, 503)
  cambiarEscudo(@Contexto() contexto: ContextoDeEscuela, @UploadedFile() archivo?: { buffer: Buffer }): Promise<{ escudo: string | null }> {
    if (!archivo) throw new BadRequestException('Falta el archivo del escudo.');
    return this.escudo.reemplazar(contexto, archivo.buffer);
  }

  @Get('disciplinas')
  @ApiResponse({ status: 200, description: 'El catálogo de la plataforma, con las que ofrece la escuela.', standardSchema: esquemaDeDisciplinas })
  @ApiErrores(401, 403)
  disciplinas(@Contexto() contexto: ContextoDeEscuela): Promise<Disciplinas> {
    return this.escuela.disciplinas(contexto);
  }

  @Put('escuela/disciplinas')
  @ApiResponse({ status: 200, description: 'El catálogo con los cambios.', standardSchema: esquemaDeDisciplinas })
  @ApiErrores(400, 401, 403, 404)
  elegirDisciplinas(
    @Contexto() contexto: ContextoDeEscuela,
    @Body({ schema: esquemaDeDisciplinasElegidas }) { disciplinas }: DisciplinasElegidas,
  ): Promise<Disciplinas> {
    return this.escuela.elegirDisciplinas(contexto, disciplinas);
  }

  @Get('formas-pago')
  @ApiResponse({ status: 200, description: 'El catálogo de la plataforma, con las que acepta la escuela.', standardSchema: esquemaDeFormasDePago })
  @ApiErrores(401, 403)
  formasDePago(@Contexto() contexto: ContextoDeEscuela): Promise<FormasDePago> {
    return this.escuela.formasDePago(contexto);
  }

  /** Los pagos anteriores conservan una forma deshabilitada; los nuevos no pueden usarla (RN-11). */
  @Put('formas-pago/:id')
  @ApiResponse({ status: 200, description: 'Las formas de pago con los cambios.', standardSchema: esquemaDeFormasDePago })
  @ApiErrores(400, 401, 403, 404)
  habilitarFormaDePago(
    @Contexto() contexto: ContextoDeEscuela,
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: esquemaDeHabilitacion }) { habilitada }: Habilitacion,
  ): Promise<FormasDePago> {
    return this.escuela.habilitarFormaDePago(contexto, id, habilitada);
  }
}

/** El escudo se ve también en las pantallas sin sesión, el portal y el sitio de la escuela (ADR-013). */
@SinSesion()
@Controller('publico/escudos')
export class EscudosController {
  constructor(private readonly escudo: EscudoService) {}

  @Get(':escuela/:archivo')
  @ApiResponse({ status: 200, description: 'La imagen.', content: { 'image/png': { schema: { type: 'string', format: 'binary' } }, 'image/jpeg': { schema: { type: 'string', format: 'binary' } } } })
  @ApiErrores(404)
  async ver(
    @Param('escuela') escuela: string,
    @Param('archivo') archivo: string,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<StreamableFile> {
    const { contenido, tipo } = await this.escudo.leer(escuela, archivo);
    // El nombre cambia con cada escudo, así que el navegador lo puede guardar para siempre.
    respuesta.set({ 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
    return new StreamableFile(contenido, { type: tipo, length: contenido.length });
  }
}
