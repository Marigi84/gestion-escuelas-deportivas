import type { INestApplication } from '@nestjs/common';
import type { Express } from 'express';
import { CONFIGURACION, type Configuracion } from './comun/configuracion.js';
import { FiltroDeErrores } from './comun/filtro-de-errores.js';
import { ValidacionDeDatos } from './comun/validacion-de-datos.js';
import { publicarDocumentacion } from './contrato/contrato.js';

/** Configuración común de la aplicación, compartida por main.ts y las pruebas. */
export function configurarAplicacion(app: INestApplication): void {
  // Todas las rutas van bajo /api/v1 (ADR-014).
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new FiltroDeErrores());
  // Valida los datos que declaran un esquema, por ejemplo @Body({ schema: esquemaDePago }).
  app.useGlobalPipes(new ValidacionDeDatos());
  (app.getHttpAdapter().getInstance() as Express).disable('x-powered-by');

  // La aplicación web está en otro subdominio (app.sportgestor.com.ar) y llama a la API con la cookie de
  // sesión. Solo las direcciones de ORIGENES_PERMITIDOS pueden hacerlo (ADR-013, ADR-016).
  // Las pruebas que montan un controlador suelto no tienen configuración: sin ella no se habilita CORS.
  const configuracion = obtenerConfiguracion(app);
  const origenesPermitidos = configuracion?.origenesPermitidos ?? [];
  if (origenesPermitidos.length > 0) {
    app.enableCors({
      origin: [...origenesPermitidos],
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      maxAge: 600,
    });
  }

  // La página para ver y probar los endpoints existe solo en desarrollo (ADR-014).
  if (configuracion?.entorno === 'local') publicarDocumentacion(app);
}

function obtenerConfiguracion(app: INestApplication): Configuracion | undefined {
  try {
    return app.get<Configuracion>(CONFIGURACION, { strict: false });
  } catch {
    return undefined;
  }
}
