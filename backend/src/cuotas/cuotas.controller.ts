import { Body, Controller, Get, Param, type PipeTransform, Post, Query } from '@nestjs/common';
import { ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { NoEncontradoError } from '../comun/errores.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto } from '../sesion/sesion.guardia.js';
import {
  type Apertura,
  esquemaDeAnio,
  esquemaDeApertura,
  esquemaDeMes,
  esquemaDeMeses,
  esquemaDeMontoNuevo,
  esquemaDeMontos,
  type Mes,
  type Meses,
  type MontoNuevo,
  type Montos,
} from './cuotas.esquemas.js';
import { MesesService } from './meses.service.js';
import { MontosService } from './montos.service.js';

/** Un mes de la dirección, como "2027-03". La base guarda los años 2020 a 2100. */
const aPeriodo: PipeTransform<string, string> = {
  transform: (texto) => {
    if (!/^(20[2-9]\d|2100)-(0[1-9]|1[0-2])$/.test(texto)) throw new NoEncontradoError('No existe ese mes.');
    return texto;
  },
};
const ApiPeriodo = (): MethodDecorator => ApiParam({ name: 'periodo', schema: { type: 'string' }, description: 'AAAA-MM.' });

/** El monto de la cuota (P-08, CU-09). */
@Controller('montos-cuota')
export class MontosController {
  constructor(private readonly montos: MontosService) {}

  @Get()
  @ApiResponse({ status: 200, description: 'Los montos, del último al primero.', standardSchema: esquemaDeMontos })
  @ApiErrores(401, 403)
  listar(@Contexto() contexto: ContextoDeEscuela): Promise<Montos> {
    return this.montos.listar(contexto);
  }

  /** Rige desde su fecha. Las cuotas ya generadas no cambian (RN-02). */
  @Post()
  @ApiResponse({ status: 201, description: 'El historial con el monto nuevo.', standardSchema: esquemaDeMontos })
  @ApiErrores(400, 401, 403, 409, 422)
  agregar(@Contexto() contexto: ContextoDeEscuela, @Body({ schema: esquemaDeMontoNuevo }) nuevo: MontoNuevo): Promise<Montos> {
    return this.montos.agregar(contexto, nuevo);
  }
}

/** Los meses y su apertura (P-08 y P-09, CU-10). */
@Controller('meses')
export class MesesController {
  constructor(private readonly meses: MesesService) {}

  @Get()
  @ApiQuery({ name: 'anio', required: false, schema: { type: 'integer', minimum: 2020, maximum: 2100 }, description: 'Si falta, el año en curso.' })
  @ApiResponse({ status: 200, description: 'Los doce meses del año con su estado.', standardSchema: esquemaDeMeses })
  @ApiErrores(400, 401, 403)
  listar(@Contexto() contexto: ContextoDeEscuela, @Query({ schema: esquemaDeAnio }) { anio }: { anio?: number }): Promise<Meses> {
    return this.meses.listar(contexto, anio);
  }

  @Get(':periodo')
  @ApiPeriodo()
  @ApiResponse({ status: 200, description: 'Las condiciones del mes o, si no se abrió, las que se proponen.', standardSchema: esquemaDeMes })
  @ApiErrores(401, 403, 404)
  consultar(@Contexto() contexto: ContextoDeEscuela, @Param('periodo', aPeriodo) periodo: string): Promise<Mes> {
    return this.meses.consultar(contexto, periodo);
  }

  /** Genera una cuota por alumno activo y descuenta los saldos a favor (RN-03, RN-06, RN-15). */
  @Post(':periodo/apertura')
  @ApiPeriodo()
  @ApiResponse({ status: 201, description: 'El mes abierto, con el resultado.', standardSchema: esquemaDeMes })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  abrir(@Contexto() contexto: ContextoDeEscuela, @Param('periodo', aPeriodo) periodo: string, @Body({ schema: esquemaDeApertura }) apertura: Apertura): Promise<Mes> {
    return this.meses.abrir(contexto, periodo, apertura);
  }
}
