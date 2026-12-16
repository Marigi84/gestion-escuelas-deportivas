import type { INestApplication } from '@nestjs/common';
import type { Express } from 'express';
import { FiltroDeErrores } from './comun/filtro-de-errores';

/** Configuración común de la aplicación, compartida por main.ts y las pruebas. */
export function configurarAplicacion(app: INestApplication): void {
  // Todas las rutas van bajo /api/v1 (ADR-014).
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new FiltroDeErrores());
  (app.getHttpAdapter().getInstance() as Express).disable('x-powered-by');
}
