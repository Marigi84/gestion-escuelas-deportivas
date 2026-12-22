import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { z } from 'zod';
import { esquemaDeProblema } from '../comun/filtro-de-errores.js';

interface EsquemaConvertido {
  schema: Record<string, unknown>;
  components: Record<string, Record<string, unknown>>;
}

/**
 * Pasa un esquema de Zod a OpenAPI. Los que tienen nombre (`.meta({ id })`) quedan en `components/schemas`, para
 * que el cliente generado tenga un tipo con ese nombre.
 */
function convertirEsquema(esquema: unknown, opciones: { schemaType: 'input' | 'output' }): EsquemaConvertido | undefined {
  if (!(esquema instanceof z.ZodType)) return undefined;
  const { definitions = {}, ...schema } = z.toJSONSchema(esquema, {
    target: 'openapi-3.0',
    io: opciones.schemaType,
  }) as Record<string, unknown> & { definitions?: EsquemaConvertido['components'] };
  delete schema.$schema;
  return { schema, components: definitions };
}

/** El contrato OpenAPI de la API, armado desde el código (ADR-014). De acá sale el cliente de la aplicación web. */
export function crearContrato(app: INestApplication): OpenAPIObject {
  const informacion = new DocumentBuilder()
    .setTitle('API de SportGestor')
    .setDescription('Convenciones: ADR-014. Los pedidos que modifican datos llevan el encabezado X-CSRF-Token (ADR-011).')
    .setVersion('1')
    .build();
  const contrato = SwaggerModule.createDocument(app, informacion, {
    standardSchemaConverter: convertirEsquema,
    operationIdFactory: (controlador, metodo) => `${controlador.replace(/Controller$/, '')}_${metodo}`,
  });
  const problema = convertirEsquema(esquemaDeProblema, { schemaType: 'output' });
  contrato.components = {
    ...contrato.components,
    schemas: { ...contrato.components?.schemas, ...problema?.components },
  };
  return contrato;
}

/** Página para ver y probar los endpoints, en /api/v1/docs. Solo se publica en desarrollo. */
export function publicarDocumentacion(app: INestApplication): void {
  SwaggerModule.setup('api/v1/docs', app, () => crearContrato(app));
}
