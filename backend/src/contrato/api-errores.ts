import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

const DESCRIPCIONES = {
  400: 'Los datos no son válidos.',
  401: 'No hay una sesión iniciada.',
  403: 'Falta el token CSRF o no tiene permiso.',
  404: 'No existe, o es de otra escuela.',
  409: 'Choca con el estado actual de los datos.',
  413: 'El archivo es demasiado grande.',
  422: 'No se cumple una regla de negocio: `codigo` dice cuál.',
  503: 'La base de datos u otro servicio no responde.',
} as const;

/** Documenta en el contrato los errores que puede responder un endpoint, todos en Problem Details (ADR-014). */
export function ApiErrores(...estados: (keyof typeof DESCRIPCIONES)[]): MethodDecorator {
  return applyDecorators(
    ...estados.map((status) =>
      ApiResponse({
        status,
        description: DESCRIPCIONES[status],
        content: { 'application/problem+json': { schema: { $ref: '#/components/schemas/Problema' } } },
      }),
    ),
  );
}
