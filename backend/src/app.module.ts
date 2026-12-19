import { Module } from '@nestjs/common';
import { BaseDeDatos } from './comun/base-de-datos';
import { CONFIGURACION, leerConfiguracion } from './comun/configuracion';
import { RelojDeNegocio } from './comun/reloj-de-negocio';
import { PagosController } from './pagos/pagos.controller';
import { PagosService } from './pagos/pagos.service';
import { SaludController } from './salud/salud.controller';
import { SesionController } from './sesion/sesion.controller';
import { SincronizacionController } from './sincronizacion/sincronizacion.controller';
import { SincronizacionService } from './sincronizacion/sincronizacion.service';

// El código se organiza por módulo de negocio (salud, sesion, pagos, sincronizacion, y después alumnos, cuotas...).
@Module({
  controllers: [SaludController, SesionController, PagosController, SincronizacionController],
  providers: [
    { provide: CONFIGURACION, useFactory: () => leerConfiguracion(process.env) },
    { provide: RelojDeNegocio, useFactory: () => new RelojDeNegocio() },
    BaseDeDatos,
    PagosService,
    SincronizacionService,
  ],
})
export class AppModule {}
