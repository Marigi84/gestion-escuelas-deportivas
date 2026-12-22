import { Controller, Get, Inject } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { contextoProvisorio } from '../comun/sesion-provisoria.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { type CopiaEscuela, esquemaDeCopiaEscuela } from './sincronizacion.esquemas.js';
import { SincronizacionService } from './sincronizacion.service.js';

@Controller('copia-escuela')
export class SincronizacionController {
  constructor(
    private readonly sincronizacion: SincronizacionService,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
  ) {}

  /** Copia completa de la escuela para trabajar sin conexión (ADR-012). La app la baja cada vez que abre con conexión. */
  @Get()
  @ApiResponse({ status: 200, description: 'La copia de la escuela.', standardSchema: esquemaDeCopiaEscuela })
  @ApiErrores(401)
  copia(): Promise<CopiaEscuela> {
    return this.sincronizacion.copiaDeLaEscuela(contextoProvisorio(this.configuracion));
  }
}
