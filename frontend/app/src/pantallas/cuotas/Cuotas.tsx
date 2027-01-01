import { useCallback, useMemo } from 'react';
import { Link } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Buscador } from '../../componentes/ui/Buscador.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Paginador } from '../../componentes/ui/Paginador.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { useFiltros } from '../../componentes/useFiltros.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { conMayuscula, formatearFecha, hoyEnArgentina, nombreDelMes } from '../../formato/fechas.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { nombreCompleto } from '../etiquetas.ts';
import { ESTADOS_DE_CUOTA, EstadoDeCuota } from './estados.tsx';
import { pedirSinCuota } from './SinCuota.tsx';

type Estado = Esquemas['Cuota']['estado'];
const esEstado = (texto: string): texto is Estado => texto in ESTADOS_DE_CUOTA;
const esMes = (texto: string) => /^20[2-9]\d-(0[1-9]|1[0-2])$/.test(texto);

/** El mes en curso y los 23 anteriores. Si se llegó con otro, también está. */
function mesesParaElegir(enCurso: string, elegido: string): string[] {
  const [anio = 0, mes = 0] = enCurso.split('-').map(Number);
  const meses = Array.from({ length: 24 }, (_, i) => new Date(Date.UTC(anio, mes - 1 - i, 1)).toISOString().slice(0, 7));
  return elegido === 'todos' || meses.includes(elegido) ? meses : [...meses, elegido].sort().reverse();
}

/** P-10: las cuotas por alumno, mes y estado (CU-12, #69). Muestra las del mes en curso, salvo que se elija otra cosa. */
export function Cuotas() {
  const { filtro, pagina, poner, irAPagina, paraVolver } = useFiltros();
  const enCurso = hoyEnArgentina().slice(0, 7);
  const texto = filtro('texto');
  const elegido = filtro('periodo');
  const periodo = elegido === 'todos' || esMes(elegido) ? elegido : enCurso;
  const estado = esEstado(filtro('estado')) ? (filtro('estado') as Estado) : '';
  const buscar = useCallback((escrito: string) => poner('texto', escrito), [poner]);
  const meses = useMemo(() => mesesParaElegir(enCurso, periodo), [enCurso, periodo]);
  const pedido = usePedido(
    useCallback(
      () => datosDe(api.GET('/api/v1/cuotas', { params: { query: { pagina, ...(texto && { texto }), ...(estado && { estado }), ...(periodo !== 'todos' && { periodo }) } } })),
      [texto, periodo, estado, pagina],
    ),
  );
  const sinCuota = usePedido(useCallback(async () => (periodo === 'todos' ? [] : pedirSinCuota(periodo)), [periodo]));
  const faltan = sinCuota.estado === 'listo' ? sinCuota.datos.filter((a) => !a.anulada).length : 0;

  return (
    <section className="panel">
      <h1>Cuotas</h1>
      {sinCuota.estado === 'error' && <Aviso tipo="error" accion={<Boton onClick={sinCuota.reintentar}>Reintentar</Boton>}>No pudimos comprobar si falta la cuota de algún alumno.</Aviso>}
      {faltan > 0 && (
        <Aviso tipo="atencion" accion={<Link to={`/cuotas/meses/${periodo}`}>Ver quiénes son</Link>}>
          {faltan === 1 ? 'Hay 1 alumno activo' : `Hay ${faltan} alumnos activos`} sin cuota de {nombreDelMes(periodo)}.
        </Aviso>
      )}
      <div className="filtros">
        <Buscador etiqueta="Buscar" ayuda="Nombre, apellido o DNI del alumno." inicial={texto} alBuscar={buscar} />
        <Campo etiqueta="Mes">
          {(c) => (
            <select {...c} value={periodo} onChange={(e) => poner('periodo', e.target.value === enCurso ? '' : e.target.value)}>
              <option value="todos">Todos los meses</option>
              {meses.map((m) => <option key={m} value={m}>{conMayuscula(nombreDelMes(m))}</option>)}
            </select>
          )}
        </Campo>
        <Campo etiqueta="Estado">
          {(c) => (
            <select {...c} value={estado} onChange={(e) => poner('estado', e.target.value)}>
              <option value="">Todos</option>
              {Object.entries(ESTADOS_DE_CUOTA).map(([valor, { texto: nombre }]) => <option key={valor} value={valor}>{nombre}</option>)}
            </select>
          )}
        </Campo>
      </div>
      <ContenidoDePedido
        pedido={pedido}
        cargando="Buscando cuotas…"
        vacio={({ total }) =>
          total === 0 &&
          (texto || estado || periodo === 'todos' ? (
            <Vacio titulo="No encontramos cuotas">Probá con otras palabras, otro mes u otro estado.</Vacio>
          ) : (
            <Vacio titulo={`No hay cuotas de ${nombreDelMes(periodo)}`}>Las cuotas se generan al abrir el mes, en <Link to={`/cuotas/meses/${periodo}`}>Meses y monto</Link>.</Vacio>
          ))
        }
      >
        {(listado) => (
          <>
            <Tabla
              titulo={listado.total === 1 ? '1 cuota' : `${listado.total} cuotas`}
              filas={listado.datos}
              claveDe={(c) => c.id}
              columnas={[
                { titulo: 'Alumno', celda: (c) => <Link to={`/cuotas/${c.id}`} state={paraVolver}>{nombreCompleto(c.alumno)}<span className="solo-lectores">, {nombreDelMes(c.periodo)}</span></Link> },
                ...(periodo === 'todos' ? [{ titulo: 'Mes', celda: (c: { periodo: string }) => conMayuscula(nombreDelMes(c.periodo)) }] : []),
                { titulo: 'Vence', celda: (c) => (c.estado === 'anulada' ? '—' : formatearFecha(c.fechaVencimiento)) },
                { titulo: 'Cuota', numero: true, celda: (c) => formatearPesos(c.importe) },
                { titulo: 'Recargo', numero: true, celda: (c) => (Number(c.recargo) > 0 ? formatearPesos(c.recargo) : '—') },
                { titulo: 'Pagado', numero: true, celda: (c) => (Number(c.pagado) > 0 ? formatearPesos(c.pagado) : '—') },
                { titulo: 'Falta pagar', numero: true, celda: (c) => formatearPesos(c.saldo) },
                { titulo: 'Estado', celda: (c) => <EstadoDeCuota estado={c.estado} /> },
              ]}
            />
            <Paginador listado={listado} alCambiar={irAPagina} />
          </>
        )}
      </ContenidoDePedido>
    </section>
  );
}
