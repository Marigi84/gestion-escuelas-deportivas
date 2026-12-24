import { Controller, Get } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto } from '../sesion/sesion.guardia.js';
import { type CopiaEscuela, esquemaDeCopiaEscuela } from './sincronizacion.esquemas.js';
import { SincronizacionService } from './sincronizacion.service.js';

@Controller('copia-escuela')
export class SincronizacionController {
  constructor(private readonly sincronizacion: SincronizacionService) {}

  /** Copia completa de la escuela para trabajar sin conexión (ADR-012). La app la baja cada vez que abre con conexión. */
  @Get()
  @ApiResponse({ status: 200, description: 'La copia de la escuela.', standardSchema: esquemaDeCopiaEscuela })
  @ApiErrores(401, 403)
  copia(@Contexto() contexto: ContextoDeEscuela): Promise<CopiaEscuela> {
    return this.sincronizacion.copiaDeLaEscuela(contexto);
  }
}
