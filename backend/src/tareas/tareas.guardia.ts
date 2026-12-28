import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { CONFIGURACION, type Configuracion } from '../comun/configuracion.js';
import { NoAutenticadoError } from '../comun/errores.js';
import { coinciden } from '../csrf/csrf.js';

/** Las tareas programadas las llama GitHub Actions con una clave, sin sesión ni cookies (ADR-016). Sin la clave configurada, se rechazan todas. */
@Injectable()
export class GuardiaDeTareas implements CanActivate {
  constructor(@Inject(CONFIGURACION) private readonly configuracion: Configuracion) {}

  canActivate(contexto: ExecutionContext): boolean {
    const { claveDeTareas } = this.configuracion;
    const encabezado = contexto.switchToHttp().getRequest<Request>().get('authorization') ?? '';
    if (!claveDeTareas || !coinciden(encabezado, `Bearer ${claveDeTareas}`)) throw new NoAutenticadoError('Falta la clave de las tareas programadas o no es la correcta.');
    return true;
  }
}
