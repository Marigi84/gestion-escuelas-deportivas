import { BadRequestException, Body, Controller, Inject, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { ContextoDeEscuela } from '../comun/base-de-datos';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion';
import { NoAutenticadoError } from '../comun/errores';
import { esquemaDePago } from './pagos.esquemas';
import { type OperacionRegistrada, PagosService } from './pagos.service';

// PROVISORIO hasta el inicio de sesión (ADR-011): escuela 1 y su administrador de los datos
// ficticios. Se usa solo fuera de producción; en producción el endpoint responde 401.
function contextoProvisorio(configuracion: Configuracion): ContextoDeEscuela {
  if (configuracion.entorno === 'produccion') throw new NoAutenticadoError();
  return { escuelaId: 1n, usuarioId: 2n };
}

@Controller('pagos')
export class PagosController {
  constructor(
    private readonly pagos: PagosService,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
  ) {}

  /** 201 si registró la operación; 200 si el `operacionId` ya existía y devuelve la guardada. */
  @Post()
  async registrar(
    @Body() cuerpo: unknown,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<OperacionRegistrada> {
    const contexto = contextoProvisorio(this.configuracion);
    const analisis = esquemaDePago.safeParse(cuerpo);
    if (!analisis.success) {
      throw new BadRequestException(analisis.error.issues.map((p) => `${p.path.join('.')}: ${p.message}`).join(' '));
    }
    const resultado = await this.pagos.registrar(contexto, analisis.data);
    respuesta.status(resultado.repetida ? 200 : 201);
    return resultado;
  }
}
