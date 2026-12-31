import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  AccesoDenegadoError,
  ConflictoError,
  esDemora,
  NoAutenticadoError,
  NoEncontradoError,
  ReglaDeNegocioError,
  ServicioNoDisponibleError,
  TokenCsrfError,
} from './errores.js';

const TITULOS: Record<number, string> = {
  400: 'Pedido inválido',
  401: 'Sesión no iniciada',
  403: 'Acceso denegado',
  404: 'No encontrado',
  405: 'Método no permitido',
  406: 'Formato no aceptable',
  409: 'Conflicto',
  413: 'Archivo demasiado grande',
  415: 'Tipo de contenido no soportado',
  422: 'Regla de negocio no cumplida',
  500: 'Error interno',
  503: 'Servicio no disponible',
};

/** El cuerpo de todos los errores de la API: Problem Details (RFC 9457) más el código de la regla (ADR-014). */
export const esquemaDeProblema = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.number().int(),
    detail: z.string().meta({ description: 'Mensaje para mostrar a la persona.' }),
    instance: z.string(),
    codigo: z.string().optional().meta({ description: 'Regla que no se cumplió, por ejemplo RN-16.' }),
  })
  .meta({ id: 'Problema' });

type Problema = z.infer<typeof esquemaDeProblema>;

/**
 * Convierte todos los errores en Problem Details (RFC 9457, `application/problem+json`), con los
 * títulos en español (ADR-014). Un error inesperado responde 500 sin mostrar detalles internos.
 */
@Catch()
export class FiltroDeErrores implements ExceptionFilter {
  private readonly registro = new Logger(FiltroDeErrores.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const pedido = http.getRequest<Request>();
    const respuesta = http.getResponse<Response>();

    const problema = this.armarProblema(error, pedido.originalUrl);
    respuesta.status(problema.status).type('application/problem+json').json(problema);
  }

  private armarProblema(error: unknown, instancia: string): Problema {
    const problema = (status: number, detalle: string): Problema => ({
      type: 'about:blank',
      title: TITULOS[status] ?? 'Error',
      status,
      detail: detalle,
      instance: instancia,
    });

    if (error instanceof ReglaDeNegocioError) {
      return { ...problema(422, error.message), codigo: error.codigo };
    }
    if (error instanceof TokenCsrfError) {
      return { ...problema(403, error.message), codigo: error.codigo };
    }
    if (error instanceof AccesoDenegadoError) {
      return { ...problema(403, error.message), ...(error.codigo === undefined ? {} : { codigo: error.codigo }) };
    }
    if (error instanceof NoAutenticadoError) {
      return problema(401, error.message);
    }
    if (error instanceof ConflictoError) {
      return problema(409, error.message);
    }
    if (error instanceof NoEncontradoError) {
      return problema(404, error.message);
    }
    if (error instanceof ServicioNoDisponibleError) {
      return problema(503, error.message);
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      return problema(status, status === 404 ? 'No existe el recurso pedido.' : error.message);
    }
    if (esDemora(error)) {
      this.registro.warn(error instanceof Error ? error.message : String(error));
      return problema(503, 'El servidor está ocupado y no pudo terminar. No se guardó nada: probá de nuevo en un momento.');
    }
    this.registro.error(error instanceof Error ? error.stack : String(error));
    return problema(500, 'Ocurrió un error inesperado.');
  }
}
