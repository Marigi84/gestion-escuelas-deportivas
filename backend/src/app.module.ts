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
import { IngresoService } from './sesion/ingreso.service.js';
import { SesionController } from './sesion/sesion.controller.js';
import { GuardiaDeSesion } from './sesion/sesion.guardia.js';
import { SesionesService } from './sesion/sesiones.service.js';
import { SincronizacionController } from './sincronizacion/sincronizacion.controller.js';
import { SincronizacionService } from './sincronizacion/sincronizacion.service.js';

// El código se organiza por módulo de negocio (salud, sesion, pagos, sincronizacion, y después alumnos, cuotas...).
@Module({
  controllers: [SaludController, CsrfController, SesionController, PagosController, SincronizacionController],
  providers: [
    { provide: CONFIGURACION, useFactory: () => leerConfiguracion(process.env) },
    { provide: RelojDeNegocio, useFactory: () => new RelojDeNegocio() },
    // Valen para todos los endpoints: ninguno queda sin protección por olvido. Primero CSRF, después la sesión.
    { provide: APP_GUARD, useClass: GuardiaCsrf },
    { provide: APP_GUARD, useClass: GuardiaDeSesion },
    BaseDeDatos,
    AuditoriaService,
    IngresoService,
    PagosService,
    SesionesService,
    SincronizacionService,
  ],
})
export class AppModule {}
