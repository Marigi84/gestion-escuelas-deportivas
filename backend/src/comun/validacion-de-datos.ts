import { BadRequestException, StandardSchemaValidationPipe } from '@nestjs/common';

type Problemas = Parameters<StandardSchemaValidationPipe['exceptionFactory']>[0];

/** "partes.0.importe: El importe tiene que ser mayor que cero." */
function describir({ path = [], message }: Problemas[number]): string {
  const lugar = path.map((paso) => String(typeof paso === 'object' ? paso.key : paso)).join('.');
  return lugar === '' ? message : `${lugar}: ${message}`;
}

/** Valida los datos de entrada con el esquema que declara cada endpoint. Si no cumplen, responde 400 y dice qué está mal. */
export class ValidacionDeDatos extends StandardSchemaValidationPipe {
  constructor() {
    super({ exceptionFactory: (problemas) => new BadRequestException(problemas.map(describir).join(' ')) });
  }
}
