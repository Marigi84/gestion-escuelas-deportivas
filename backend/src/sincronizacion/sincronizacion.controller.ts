import { Controller, Get, Inject } from '@nestjs/common';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion';
import { contextoProvisorio } from '../comun/sesion-provisoria';
import { type CopiaEscuela, SincronizacionService } from './sincronizacion.service';

@Controller('copia-escuela')
export class SincronizacionController {
  constructor(
    private readonly sincronizacion: SincronizacionService,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
  ) {}

  /** Copia completa de la escuela para trabajar sin conexión (ADR-012). La app la baja cada vez que abre con conexión. */
  @Get()
  copia(): Promise<CopiaEscuela> {
    return this.sincronizacion.copiaDeLaEscuela(contextoProvisorio(this.configuracion));
  }
}
