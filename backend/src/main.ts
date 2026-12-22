import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configurarAplicacion } from './configurar-aplicacion.js';

// Punto de entrada. Vercel lo detecta y despliega toda la API como una sola función (ADR-016);
// en la máquina de cada persona corre como un servidor Node común.
async function iniciar(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configurarAplicacion(app);
  await app.listen(process.env.PORT ?? 3000);
}

void iniciar();
