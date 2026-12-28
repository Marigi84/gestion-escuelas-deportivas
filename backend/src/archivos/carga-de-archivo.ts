import { applyDecorators, type ArgumentsHost, Catch, PayloadTooLargeException, UseFilters, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { FiltroDeErrores } from '../comun/filtro-de-errores.js';

/** El endpoint recibe un archivo en el campo `archivo` de un formulario. Si pasa del máximo, responde 413 con `mensaje`. */
export function CargaDeArchivo(tamanoMaximo: number, mensaje: string): MethodDecorator {
  @Catch(PayloadTooLargeException)
  class FiltroDeTamano extends FiltroDeErrores {
    override catch(_: PayloadTooLargeException, host: ArgumentsHost): void {
      super.catch(new PayloadTooLargeException(mensaje), host);
    }
  }
  return applyDecorators(
    UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: tamanoMaximo, files: 1 } })),
    UseFilters(FiltroDeTamano),
    ApiConsumes('multipart/form-data'),
    ApiBody({ schema: { type: 'object', required: ['archivo'], properties: { archivo: { type: 'string', format: 'binary' } } } }),
  );
}
