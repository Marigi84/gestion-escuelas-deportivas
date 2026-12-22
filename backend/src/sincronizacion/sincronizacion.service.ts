import { Injectable } from '@nestjs/common';
import { BaseDeDatos, type ContextoDeEscuela, type Transaccion } from '../comun/base-de-datos.js';
import { RelojDeNegocio } from '../comun/reloj-de-negocio.js';

/** Lo que se cobra: los mismos conceptos que acepta `POST /pagos` (restricción ck_pago_concepto). */
export type ConceptoDeDeuda = 'cuotas' | 'evento' | 'indumentaria';

export interface DeudaCopia {
  concepto: ConceptoDeDeuda;
  /** Identifica la deuda dentro de la copia, por ejemplo "cuota-12" o "inscripcion-2". Solo sirve en el dispositivo. */
  referenciaId: string;
  descripcion: string;
  /** Importe decimal como texto, por ejemplo "27000.00" (ADR-014). */
  saldo: string;
}

export interface AlumnoCopia {
  id: string;
  nombre: string;
  apellido: string;
  /** Año de nacimiento (RN-35). */
  categoria: string;
  grupoFamiliarId: string | null;
  /** `false` si se dio de baja: igual puede pagar lo que debe (RN-32). */
  activo: boolean;
  deuda: DeudaCopia[];
}

export interface FormaPagoCopia {
  id: number;
  nombre: string;
}

/** La copia de la escuela para usar sin conexión (ADR-012). NUNCA lleva datos de salud (RN-26). */
export interface CopiaEscuela {
  escuela: { codigo: string; nombre: string };
  generadaEn: string;
  alumnos: AlumnoCopia[];
  formasPago: FormaPagoCopia[];
}

interface FilaEscuela {
  codigo: string;
  nombre: string;
}

interface FilaAlumno {
  id: string;
  nombre: string;
  apellido: string;
  categoria: string;
  grupo_familiar_id: string | null;
  activo: boolean;
}

interface FilaDeuda {
  alumno_id: string;
  concepto: ConceptoDeDeuda;
  tipo: 'cuota' | 'recargo' | 'inscripcion' | 'pedido';
  deuda_id: string;
  saldo: string;
  anio: number | null;
  mes: number | null;
  evento: string | null;
  pedido: string | null;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function nombreDelMes(anio: number | null, mes: number | null): string {
  return anio === null || mes === null ? '' : `${MESES[mes - 1] ?? mes} ${anio}`;
}

function describir(fila: FilaDeuda): string {
  switch (fila.tipo) {
    case 'cuota':
      return `Cuota ${nombreDelMes(fila.anio, fila.mes)}`.trim();
    case 'recargo':
      return `Recargo de la cuota ${nombreDelMes(fila.anio, fila.mes)}`.trim();
    case 'inscripcion':
      return fila.evento ?? 'Inscripción a un evento';
    case 'pedido':
      return fila.pedido ?? 'Pedido de indumentaria';
  }
}

/**
 * Copia de la escuela para el modo sin conexión (ADR-012, CU-16).
 *
 * Fuera de alcance de esta prueba de concepto: tutores, eventos y pedidos vigentes sin deuda,
 * y el permiso por rol (hoy usa la sesión provisoria).
 */
@Injectable()
export class SincronizacionService {
  constructor(
    private readonly baseDeDatos: BaseDeDatos,
    private readonly reloj: RelojDeNegocio,
  ) {}

  /**
   * Arma la copia completa en UNA transacción y con cuatro consultas fijas, sin importar cuántos
   * alumnos tenga la escuela (ADR-015: nada de una consulta por alumno). Lee solo columnas que no
   * son de salud: la tabla `datos_salud` no se toca.
   */
  copiaDeLaEscuela(contexto: ContextoDeEscuela): Promise<CopiaEscuela> {
    return this.baseDeDatos.enEscuela(contexto, (tx) => this.armarCopia(tx, contexto));
  }

  private async armarCopia(tx: Transaccion, contexto: ContextoDeEscuela): Promise<CopiaEscuela> {
    const { escuelaId } = contexto;

    // 1. La escuela (la tabla no tiene seguridad por filas: se filtra por la de la sesión).
    const escuelas = await tx.$queryRaw<FilaEscuela[]>`
      select codigo, nombre from escuela where id = ${escuelaId}`;

    // 2. Alumnos activos (RN-36) y los dados de baja que todavía deben algo, que pueden pagarlo sin volver a
    //    darlos de alta (RN-32). v_alumno no trae datos de salud (RN-26).
    const alumnos = await tx.$queryRaw<FilaAlumno[]>`
      select a.id::text as id, a.nombre, a.apellido, va.categoria::text as categoria,
             a.grupo_familiar_id::text as grupo_familiar_id, va.activo
      from v_alumno va
      join alumno a on a.escuela_id = va.escuela_id and a.id = va.id
      where va.escuela_id = ${escuelaId}
        and (va.activo or exists (select 1 from v_deuda d
                                  where d.escuela_id = va.escuela_id and d.alumno_id = va.id and d.saldo > 0))
      order by a.apellido, a.nombre, a.id`;

    // 3. Deuda con saldo, por concepto, de todos los alumnos (activos o no). Una sola consulta para todos.
    const deudas = await tx.$queryRaw<FilaDeuda[]>`
      select d.alumno_id::text as alumno_id, d.concepto, d.tipo, d.deuda_id::text as deuda_id,
             d.saldo::numeric(12,2)::text as saldo,
             m.anio::int as anio, m.mes::int as mes, e.nombre as evento, p.descripcion as pedido
      from v_deuda d
      left join cuota c on d.tipo = 'cuota' and c.escuela_id = d.escuela_id and c.id = d.deuda_id
      left join recargo r on d.tipo = 'recargo' and r.escuela_id = d.escuela_id and r.id = d.deuda_id
      left join cuota cr on cr.escuela_id = r.escuela_id and cr.id = r.cuota_id
      left join mes m on m.escuela_id = d.escuela_id and m.id = coalesce(c.mes_id, cr.mes_id)
      left join inscripcion_evento ie on d.tipo = 'inscripcion' and ie.escuela_id = d.escuela_id and ie.id = d.deuda_id
      left join evento e on e.escuela_id = ie.escuela_id and e.id = ie.evento_id
      left join pedido_indumentaria p on d.tipo = 'pedido' and p.escuela_id = d.escuela_id and p.id = d.deuda_id
      where d.escuela_id = ${escuelaId} and d.saldo > 0
      order by d.alumno_id, d.concepto, d.vencimiento nulls last, d.tipo, d.deuda_id`;

    // 4. Formas de pago habilitadas en la escuela (RN-11).
    const formasPago = await tx.$queryRaw<FormaPagoCopia[]>`
      select fp.id::int as id, fp.nombre
      from escuela_forma_pago efp
      join forma_pago fp on fp.id = efp.forma_pago_id
      where efp.escuela_id = ${escuelaId} and efp.habilitada
      order by fp.id`;

    const escuela = escuelas[0];
    if (!escuela) throw new Error(`No existe la escuela ${escuelaId}.`);

    const deudaPorAlumno = new Map<string, DeudaCopia[]>();
    for (const fila of deudas) {
      const lista = deudaPorAlumno.get(fila.alumno_id) ?? [];
      lista.push({
        concepto: fila.concepto,
        referenciaId: `${fila.tipo}-${fila.deuda_id}`,
        descripcion: describir(fila),
        saldo: fila.saldo,
      });
      deudaPorAlumno.set(fila.alumno_id, lista);
    }

    return {
      escuela: { codigo: escuela.codigo, nombre: escuela.nombre },
      generadaEn: this.reloj.ahora().toISOString(),
      alumnos: alumnos.map((alumno) => ({
        id: alumno.id,
        nombre: alumno.nombre,
        apellido: alumno.apellido,
        categoria: alumno.categoria,
        grupoFamiliarId: alumno.grupo_familiar_id,
        activo: alumno.activo,
        deuda: deudaPorAlumno.get(alumno.id) ?? [],
      })),
      formasPago: formasPago.map((forma) => ({ id: forma.id, nombre: forma.nombre })),
    };
  }
}
