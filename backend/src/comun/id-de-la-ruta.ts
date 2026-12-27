import type { PipeTransform } from '@nestjs/common';
import { ApiParam } from '@nestjs/swagger';
import { NoEncontradoError } from './errores.js';

/** El identificador de la dirección, para `@Param('id', ...)`. Si no puede ser uno, no existe. */
export const idDeLaRuta = (noExiste: string): PipeTransform<string, bigint> => ({
  transform: (texto) => {
    if (!/^[1-9]\d{0,17}$/.test(texto)) throw new NoEncontradoError(noExiste);
    return BigInt(texto);
  },
});

/** Los identificadores viajan como texto (ADR-014). */
export const ApiId = (nombre = 'id'): MethodDecorator => ApiParam({ name: nombre, schema: { type: 'string' } });
