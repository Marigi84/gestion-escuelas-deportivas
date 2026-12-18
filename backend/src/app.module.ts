import { Module } from '@nestjs/common';
import { BaseDeDatos } from './comun/base-de-datos';
import { CONFIGURACION, leerConfiguracion } from './comun/configuracion';
import { RelojDeNegocio } from './comun/reloj-de-negocio';
import { PagosController } from './pagos/pagos.controller';
import { PagosService } from './pagos/pagos.service';
import { SaludController } from './salud/salud.controller';
import { SesionController } from './sesion/sesion.controller';

// El código se organiza por módulo de negocio (salud, sesion, y después alumnos, cuotas, pagos...).
@Module({
  controllers: [SaludController, SesionController, PagosController],
  providers: [
    { provide: CONFIGURACION, useFactory: () => leerConfiguracion(process.env) },
    { provide: RelojDeNegocio, useFactory: () => new RelojDeNegocio() },
    BaseDeDatos,
    PagosService,
  ],
})
export class AppModule {}
