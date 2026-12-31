import { Body, Controller, Delete, Get, HttpCode, Param, type PipeTransform, Post, Query } from '@nestjs/common';
import { ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import type { ContextoDeEscuela } from '../comun/base-de-datos.js';
import { NoEncontradoError } from '../comun/errores.js';
import { ApiId, idDeLaRuta } from '../comun/id-de-la-ruta.js';
import { TAMANO_MAXIMO } from '../comun/paginacion.js';
import { ApiErrores } from '../contrato/api-errores.js';
import { Contexto } from '../sesion/sesion.guardia.js';
import {
  type Ajuste,
  type AlumnosSinCuota,
  type Apertura,
  type Cuota,
  type CuotaNueva,
  esquemaDeAjuste,
  esquemaDeAlumnosSinCuota,
  esquemaDeCuota,
  esquemaDeCuotaNueva,
  esquemaDeFiltroDeCuotas,
  esquemaDeListadoDeCuotas,
  esquemaDeMotivo,
  type FiltroDeCuotas,
  type ListadoDeCuotas,
  type Motivo,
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
import { CuotasService } from './cuotas.service.js';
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

/** Los meses y su apertura (P-08 y P-09, CU-10, CU-11). */
@Controller('meses')
export class MesesController {
  constructor(
    private readonly meses: MesesService,
    private readonly cuotas: CuotasService,
  ) {}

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

  /** Solo si ninguna cuota tiene pagos posteriores a la apertura. Los saldos a favor vuelven a estar disponibles (RN-61). */
  @Post(':periodo/apertura/anulacion')
  @ApiPeriodo()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'El mes, sin cuotas. Si es el que está en curso, se puede abrir de nuevo.', standardSchema: esquemaDeMes })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  anularApertura(@Contexto() contexto: ContextoDeEscuela, @Param('periodo', aPeriodo) periodo: string, @Body({ schema: esquemaDeMotivo }) { motivo }: Motivo): Promise<Mes> {
    return this.meses.anularApertura(contexto, periodo, motivo);
  }

  /** Un mes que no se cobra (RN-04). Se puede marcar por adelantado. */
  @Post(':periodo/sin-cobro')
  @ApiPeriodo()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'El mes, marcado como sin cobro.', standardSchema: esquemaDeMes })
  @ApiErrores(401, 403, 404, 409)
  marcarSinCobro(@Contexto() contexto: ContextoDeEscuela, @Param('periodo', aPeriodo) periodo: string): Promise<Mes> {
    return this.meses.marcarSinCobro(contexto, periodo);
  }

  @Delete(':periodo/sin-cobro')
  @ApiPeriodo()
  @ApiResponse({ status: 200, description: 'El mes, otra vez sin abrir.', standardSchema: esquemaDeMes })
  @ApiErrores(401, 403, 404, 409)
  quitarSinCobro(@Contexto() contexto: ContextoDeEscuela, @Param('periodo', aPeriodo) periodo: string): Promise<Mes> {
    return this.meses.quitarSinCobro(contexto, periodo);
  }

  @Get(':periodo/alumnos-sin-cuota')
  @ApiPeriodo()
  @ApiResponse({ status: 200, description: 'Los alumnos activos sin cuota. Si el mes no está abierto, ninguno.', standardSchema: esquemaDeAlumnosSinCuota })
  @ApiErrores(401, 403, 404)
  listarSinCuota(@Contexto() contexto: ContextoDeEscuela, @Param('periodo', aPeriodo) periodo: string): Promise<AlumnosSinCuota> {
    return this.cuotas.listarSinCuota(contexto, periodo);
  }
}

const aId = idDeLaRuta('No existe esa cuota.');

/** Las cuotas y sus correcciones (P-10, CU-12). */
@Controller('cuotas')
export class CuotasController {
  constructor(private readonly cuotas: CuotasService) {}

  @Get()
  @ApiQuery({ name: 'texto', required: false, schema: { type: 'string' }, description: 'Nombre, apellido o DNI del alumno.' })
  @ApiQuery({ name: 'periodo', required: false, schema: { type: 'string' }, description: 'AAAA-MM.' })
  @ApiQuery({ name: 'estado', required: false, enum: ['por_vencer', 'vencida', 'pagada', 'anulada'] })
  @ApiQuery({ name: 'pagina', required: false, schema: { type: 'integer', minimum: 0, default: 0 } })
  @ApiQuery({ name: 'tamano', required: false, schema: { type: 'integer', minimum: 1, maximum: TAMANO_MAXIMO, default: 50 } })
  @ApiResponse({ status: 200, description: 'Las cuotas, por alumno y de la más nueva a la más vieja.', standardSchema: esquemaDeListadoDeCuotas })
  @ApiErrores(400, 401, 403)
  listar(@Contexto() contexto: ContextoDeEscuela, @Query({ schema: esquemaDeFiltroDeCuotas }) filtro: FiltroDeCuotas): Promise<ListadoDeCuotas> {
    return this.cuotas.listar(contexto, filtro);
  }

  @Get(':id')
  @ApiId()
  @ApiResponse({ status: 200, description: 'La cuota con sus recargos, ajustes y pagos.', standardSchema: esquemaDeCuota })
  @ApiErrores(401, 403, 404)
  consultar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint): Promise<Cuota> {
    return this.cuotas.consultar(contexto, id);
  }

  /** Para un alumno activo que no tiene cuota de un mes ya abierto (RN-30). */
  @Post()
  @ApiResponse({ status: 201, description: 'La cuota, con su saldo a favor ya descontado.', standardSchema: esquemaDeCuota })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  agregar(@Contexto() contexto: ContextoDeEscuela, @Body({ schema: esquemaDeCuotaNueva }) nueva: CuotaNueva): Promise<Cuota> {
    return this.cuotas.agregar(contexto, nueva);
  }

  /** Cambia el importe. Los recargos ya aplicados no cambian (RN-33). */
  @Post(':id/ajustes')
  @ApiId()
  @ApiResponse({ status: 201, description: 'La cuota con el importe nuevo.', standardSchema: esquemaDeCuota })
  @ApiErrores(400, 401, 403, 404, 409, 422)
  ajustar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeAjuste }) ajuste: Ajuste): Promise<Cuota> {
    return this.cuotas.ajustar(contexto, id, ajuste);
  }

  @Post(':id/anulacion')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'La cuota anulada, igual que sus recargos.', standardSchema: esquemaDeCuota })
  @ApiErrores(400, 401, 403, 404, 409)
  anular(@Contexto() contexto: ContextoDeEscuela, @Param('id', aId) id: bigint, @Body({ schema: esquemaDeMotivo }) { motivo }: Motivo): Promise<Cuota> {
    return this.cuotas.anular(contexto, id, motivo);
  }
}

const aIdDeRecargo = idDeLaRuta('No existe ese recargo.');

/** Perdonar un recargo, o anular uno que está mal (P-10, CU-12, #70). */
@Controller('recargos')
export class RecargosController {
  constructor(private readonly cuotas: CuotasService) {}

  @Post(':id/condonacion')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'Su cuota, sin el recargo. No se vuelve a aplicar (RN-10).', standardSchema: esquemaDeCuota })
  @ApiErrores(400, 401, 403, 404, 409)
  condonar(@Contexto() contexto: ContextoDeEscuela, @Param('id', aIdDeRecargo) id: bigint, @Body({ schema: esquemaDeMotivo }) { motivo }: Motivo): Promise<Cuota> {
    return this.cuotas.cerrarRecargo(contexto, id, 'condonado', motivo);
  }

  @Post(':id/anulacion')
  @ApiId()
  @HttpCode(200)
  @ApiResponse({ status: 200, description: 'Su cuota, sin el recargo.', standardSchema: esquemaDeCuota })
  @ApiErrores(400, 401, 403, 404, 409)
  anular(@Contexto() contexto: ContextoDeEscuela, @Param('id', aIdDeRecargo) id: bigint, @Body({ schema: esquemaDeMotivo }) { motivo }: Motivo): Promise<Cuota> {
    return this.cuotas.cerrarRecargo(contexto, id, 'anulado', motivo);
  }
}
