import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { configurarAplicacion } from '../configurar-aplicacion.js';
import { crearContrato } from './contrato.js';

// Escribe backend/openapi.json (`npm run contrato`). No usa la base: Prisma se conecta recién con la primera
// consulta, así que alcanza con una configuración cualquiera.
process.env.ENTORNO = 'prueba';
process.env.DATABASE_URL = 'postgresql://sin-base';
process.env.URL_APP = 'https://sin-app.example';

const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
configurarAplicacion(app);
const destino = join(import.meta.dirname, '..', '..', 'openapi.json');
writeFileSync(destino, `${JSON.stringify(crearContrato(app), null, 2)}\n`);
await app.close();
