import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { SoloLecturaEnSoporte } from '../../componentes/SoloLectura.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { usePedido } from '../../componentes/usePedido.ts';
import { conMayuscula, formatearFecha, formatearFechaHora, hoyEnArgentina, nombreDelMes } from '../../formato/fechas.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { formatearPorcentaje } from '../../formato/numeros.ts';
import { AbrirMes } from './AbrirMes.tsx';
import { AnularApertura, Anulaciones, SinCobro } from './CorregirMes.tsx';
import { EstadoDelMes } from './estados.tsx';
import { contar } from './resumen.ts';
import { SinCuota } from './SinCuota.tsx';

type DatosDelMes = Esquemas['Mes'];

/** P-09: un mes. Si es el que está en curso y no se abrió, se revisa lo que se propone y se abre (CU-10, #67). */
export function Mes() {
  const { periodo = '' } = useParams();
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/meses/{periodo}', { params: { path: { periodo } } })), [periodo]));
  return (
    <>
      <p><Link to={{ pathname: '/cuotas/meses', search: `anio=${periodo.slice(0, 4)}` }}>Volver a Meses y monto</Link></p>
      <ContenidoDePedido pedido={pedido} cargando="Cargando el mes…" vacio={() => null}>
        {(mes) => <Detalle key={mes.periodo} inicial={mes} alRecargar={pedido.reintentar} />}
      </ContenidoDePedido>
    </>
  );
}

function Detalle({ inicial, alRecargar }: { inicial: DatosDelMes; alRecargar: () => void }) {
  /** El mes después de la última acción, con lo que hay que contar de ella. */
  const [cambio, setCambio] = useState<{ mes: DatosDelMes; aviso: ReactNode } | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const mes = cambio?.mes ?? inicial;
  const nombre = nombreDelMes(mes.periodo);

  /** La cuota ya está agregada: si no se puede volver a pedir el mes, solo queda viejo su resumen. */
  async function mostrarAgregada({ id, alumno, importe }: Esquemas['Cuota']) {
    const actualizado = await datosDe(api.GET('/api/v1/meses/{periodo}', { params: { path: { periodo: mes.periodo } } })).catch(() => mes);
    setCambio({ mes: actualizado, aviso: <>{alumno.nombre} {alumno.apellido} ya tiene su cuota de {formatearPesos(importe)}. <Link to={`/cuotas/${id}`}>Ver la cuota</Link></> });
  }

  // Lo que se tocó desaparece al cambiar el mes: el foco pasa al título, y desde ahí se lee el resultado.
  useEffect(() => {
    if (cambio) titulo.current?.focus();
  }, [cambio]);

  return (
    <>
      <div className="ficha__estado">
        <h1 ref={titulo} tabIndex={-1}>{conMayuscula(nombre)}</h1>
        <EstadoDelMes estado={mes.estado} />
      </div>
      {cambio && <Aviso tipo="ok">{cambio.aviso}</Aviso>}
      {mes.estado === 'abierto' && (
        <>
          <SinCuota key={mes.abiertoEn} periodo={mes.periodo} alAgregar={mostrarAgregada} />
          <Condiciones mes={mes} />
          <AnularApertura mes={mes} alAnular={(m) => setCambio({ mes: m, aviso: `La apertura de ${nombre} quedó anulada.` })} alRecargar={alRecargar} />
        </>
      )}
      {mes.puedeAbrirse && (
        <SoloLecturaEnSoporte etiqueta="Abrir el mes">
          <AbrirMes mes={mes} alAbrir={(m) => setCambio({ mes: m, aviso: `Listo: ${nombre} quedó abierto y se ${contar(m.resumen.cuotas, 'generó', 'cuota', 'generaron')}.` })} alRecargar={alRecargar} />
        </SoloLecturaEnSoporte>
      )}
      {!mes.puedeAbrirse && (mes.estado === 'sin_abrir' || mes.estado === 'anulado') && (
        <p className="panel">
          {mes.periodo > hoyEnArgentina().slice(0, 7)
            ? 'Todavía no empezó. Se puede abrir desde el primer día del mes.'
            : 'Este mes terminó y no tiene cuotas. Solo se puede abrir el mes en curso.'}
        </p>
      )}
      {mes.estado !== 'abierto' && (
        <SinCobro
          mes={mes}
          alCambiar={(m) => setCambio({ mes: m, aviso: m.estado === 'sin_cobro' ? `${conMayuscula(nombre)} quedó marcado como sin cobro.` : `${conMayuscula(nombre)} ya no está marcado como sin cobro.` })}
          alRecargar={alRecargar}
        />
      )}
      <Anulaciones mes={mes} />
    </>
  );
}

/** Lo que quedó fijado al abrirlo y el resultado. */
function Condiciones({ mes }: { mes: DatosDelMes }) {
  const { cuotas, conDescuento, conSaldoAFavor } = mes.resumen;
  return (
    <section className="panel" aria-label="Condiciones del mes">
      <dl className="datos">
        <dt>Monto de la cuota</dt>
        <dd>{mes.monto && formatearPesos(mes.monto)}</dd>
        <dt>Vencimiento</dt>
        <dd>{mes.fechaVencimiento && formatearFecha(mes.fechaVencimiento)}</dd>
        <dt>{mes.recargos.length > 1 ? 'Recargos' : 'Recargo'}</dt>
        <dd>
          {mes.recargos.map((r) => (
            <div key={r.fechaAplicacion}>{formatearPorcentaje(r.porcentaje)} % desde el {formatearFecha(r.fechaAplicacion)}</div>
          ))}
        </dd>
        <dt>Cuotas generadas</dt>
        <dd><Link to={{ pathname: '/cuotas', search: `periodo=${mes.periodo}` }}>{contar(cuotas, 'Ver', 'cuota', 'Ver')}</Link></dd>
        <dt>Con descuento por hermanos</dt>
        <dd>{conDescuento > 0 ? `${conDescuento}, con el ${formatearPorcentaje(mes.descuentoHermanos)} %` : 'Ninguna'}</dd>
        <dt>Con saldo a favor descontado</dt>
        <dd>{conSaldoAFavor > 0 ? conSaldoAFavor : 'Ninguna'}</dd>
        <dt>Lo abrió</dt>
        <dd>{[mes.abiertoPor, mes.abiertoEn && `el ${formatearFechaHora(mes.abiertoEn)}`].filter(Boolean).join(', ')}</dd>
      </dl>
    </section>
  );
}
