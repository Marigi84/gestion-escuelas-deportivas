import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuditoriaService } from './auditoria/auditoria.service.js';
import { BaseDeDatos } from './comun/base-de-datos.js';
import { CONFIGURACION, leerConfiguracion } from './comun/configuracion.js';
import { RelojDeNegocio } from './comun/reloj-de-negocio.js';
import { CsrfController } from './csrf/csrf.controller.js';
import { GuardiaCsrf } from './csrf/csrf.guardia.js';
import { PagosController } from './pagos/pagos.controller.js';
import { PagosService } from './pagos/pagos.service.js';
import { SaludController } from './salud/salud.controller.js';
import { EscuelaDeLaSesionService } from './sesion/escuela-de-la-sesion.service.js';
import { SesionController } from './sesion/sesion.controller.js';
import { SincronizacionController } from './sincronizacion/sincronizacion.controller.js';
import { SincronizacionService } from './sincronizacion/sincronizacion.service.js';

// El código se organiza por módulo de negocio (salud, sesion, pagos, sincronizacion, y después alumnos, cuotas...).
@Module({
  controllers: [SaludController, CsrfController, SesionController, PagosController, SincronizacionController],
  providers: [
    { provide: CONFIGURACION, useFactory: () => leerConfiguracion(process.env) },
    { provide: RelojDeNegocio, useFactory: () => new RelojDeNegocio() },
    // Vale para todos los endpoints: ninguno que modifique datos queda sin protección por olvido.
    { provide: APP_GUARD, useClass: GuardiaCsrf },
    BaseDeDatos,
    AuditoriaService,
    EscuelaDeLaSesionService,
    PagosService,
    SincronizacionService,
  ],
})
export class AppModule {}
