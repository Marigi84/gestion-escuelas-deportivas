import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AdministradoresController, AdministradoresDeEscuelaController } from './administradores/administradores.controller.js';
import { AdministradoresService } from './administradores/administradores.service.js';
import { AlumnosController, CategoriasController } from './alumnos/alumnos.controller.js';
import { AlumnosService } from './alumnos/alumnos.service.js';
import { AltasYBajasService } from './alumnos/altas-y-bajas.service.js';
import { FamiliaService } from './alumnos/familia.service.js';
import { SaludDelAlumnoController } from './alumnos/salud.controller.js';
import { SaludDelAlumnoService } from './alumnos/salud.service.js';
import { ArchivosService } from './archivos/archivos.service.js';
import { AuditoriaService } from './auditoria/auditoria.service.js';
import { BaseDeDatos } from './comun/base-de-datos.js';
import { CONFIGURACION, leerConfiguracion } from './comun/configuracion.js';
import { RelojDeNegocio } from './comun/reloj-de-negocio.js';
import { ContrasenaPropiaController, RestablecimientosController } from './contrasena/contrasena.controller.js';
import { ContrasenasService, DEMORA_MINIMA } from './contrasena/contrasenas.service.js';
import { CorreoService } from './correo/correo.service.js';
import { CsrfController } from './csrf/csrf.controller.js';
import { GuardiaCsrf } from './csrf/csrf.guardia.js';
import { CuotasController, MesesController, MontosController, RecargosController } from './cuotas/cuotas.controller.js';
import { CuotasService } from './cuotas/cuotas.service.js';
import { ImputacionesService } from './cuotas/imputaciones.service.js';
import { MesesService } from './cuotas/meses.service.js';
import { MontosService } from './cuotas/montos.service.js';
import { EscudoService } from './escuela/escudo.service.js';
import { EscudosController, EscuelaController } from './escuela/escuela.controller.js';
import { EscuelaService } from './escuela/escuela.service.js';
import { EventosController } from './eventos/eventos.controller.js';
import { EventosService } from './eventos/eventos.service.js';
import { PedidosController } from './indumentaria/pedidos.controller.js';
import { PedidosService } from './indumentaria/pedidos.service.js';
import { PagosController } from './pagos/pagos.controller.js';
import { PagosService } from './pagos/pagos.service.js';
import { EscuelasController } from './plataforma/escuelas.controller.js';
import { EscuelasService } from './plataforma/escuelas.service.js';
import { SoporteController } from './plataforma/soporte.controller.js';
import { SoporteService } from './plataforma/soporte.service.js';
import { ImportacionService } from './preinscripciones/importacion.service.js';
import { PlanillasDeGoogle } from './preinscripciones/planillas-de-google.js';
import { PreinscripcionesController } from './preinscripciones/preinscripciones.controller.js';
import { PreinscripcionesService } from './preinscripciones/preinscripciones.service.js';
import { ResolucionService } from './preinscripciones/resolucion.service.js';
import { RegistroController } from './registro/registro.controller.js';
import { RegistroService } from './registro/registro.service.js';
import { SaludController } from './salud/salud.controller.js';
import { IngresoService } from './sesion/ingreso.service.js';
import { IntentosService } from './sesion/intentos.service.js';
import { SesionController } from './sesion/sesion.controller.js';
import { GuardiaDeSesion } from './sesion/sesion.guardia.js';
import { SesionesService } from './sesion/sesiones.service.js';
import { SincronizacionController } from './sincronizacion/sincronizacion.controller.js';
import { SincronizacionService } from './sincronizacion/sincronizacion.service.js';
import { AnonimizacionService } from './tareas/anonimizacion.service.js';
import { RecargosService } from './tareas/recargos.service.js';
import { TareasController } from './tareas/tareas.controller.js';
import { TutoresController } from './tutores/tutores.controller.js';
import { TutoresService } from './tutores/tutores.service.js';

// El código se organiza por módulo de negocio (salud, sesion, pagos, sincronizacion, y después alumnos, cuotas...).
@Module({
  controllers: [SaludController, CsrfController, SesionController, ContrasenaPropiaController, RestablecimientosController, EscuelaController, EscudosController, EscuelasController, AdministradoresController, AdministradoresDeEscuelaController, SoporteController, RegistroController, AlumnosController, SaludDelAlumnoController, CategoriasController, TutoresController, PreinscripcionesController, MontosController, MesesController, CuotasController, RecargosController, EventosController, PedidosController, PagosController, SincronizacionController, TareasController],
  providers: [
    { provide: CONFIGURACION, useFactory: () => leerConfiguracion(process.env) },
    { provide: RelojDeNegocio, useFactory: () => new RelojDeNegocio() },
    { provide: DEMORA_MINIMA, useValue: 1500 },
    // Valen para todos los endpoints: ninguno queda sin protección por olvido. Primero CSRF, después la sesión.
    { provide: APP_GUARD, useClass: GuardiaCsrf },
    { provide: APP_GUARD, useClass: GuardiaDeSesion },
    BaseDeDatos,
    AdministradoresService,
    AltasYBajasService,
    AlumnosService,
    AnonimizacionService,
    RecargosService,
    ArchivosService,
    AuditoriaService,
    ContrasenasService,
    CorreoService,
    EscudoService,
    EscuelaService,
    EscuelasService,
    EventosService,
    FamiliaService,
    ImportacionService,
    IngresoService,
    IntentosService,
    MesesService,
    CuotasService,
    ImputacionesService,
    MontosService,
    PagosService,
    PedidosService,
    PlanillasDeGoogle,
    PreinscripcionesService,
    ResolucionService,
    RegistroService,
    SaludDelAlumnoService,
    SesionesService,
    SoporteService,
    SincronizacionService,
    TutoresService,
  ],
})
export class AppModule {}
