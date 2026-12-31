import { useCallback } from 'react';
import { Link } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { Tabla, type Columna } from '../../componentes/ui/Tabla.tsx';
import { useFiltros } from '../../componentes/useFiltros.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { conMayuscula, formatearFecha, hoyEnArgentina, nombreDelMes } from '../../formato/fechas.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { EstadoDelMes } from './estados.tsx';
import { Monto } from './Monto.tsx';

type FilaDeMes = Esquemas['MesesDelAnio']['meses'][number];

const COLUMNAS: Columna<FilaDeMes>[] = [
  { titulo: 'Mes', celda: (m) => <Link to={`/cuotas/meses/${m.periodo}`}>{conMayuscula(nombreDelMes(m.periodo))}</Link> },
  { titulo: 'Estado', celda: (m) => <EstadoDelMes estado={m.estado} /> },
  { titulo: 'Vencimiento', celda: (m) => (m.fechaVencimiento ? formatearFecha(m.fechaVencimiento) : '—') },
  { titulo: 'Monto', numero: true, celda: (m) => (m.monto ? formatearPesos(m.monto) : '—') },
];

/** Los años que acepta la API. */
const [PRIMERO, ULTIMO] = [2020, 2100];

/** P-08: los meses del año con su estado y el monto de la cuota con su historial (CU-09, CU-10; #66, #67). */
export function MesesYMonto() {
  const { filtro, poner } = useFiltros();
  const elegido = Number(filtro('anio'));
  const anio = Number.isInteger(elegido) && elegido >= PRIMERO && elegido <= ULTIMO ? elegido : Number(hoyEnArgentina().slice(0, 4));
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/meses', { params: { query: { anio } } })), [anio]));

  return (
    <>
      <h1>Meses y monto</h1>
      <section className="panel" aria-labelledby="titulo-meses">
        <div className="barra-de-listado">
          <h2 id="titulo-meses">Meses de {anio}</h2>
          <div className="acciones acciones--juntas">
            <Boton disabled={anio === PRIMERO} onClick={() => poner('anio', String(anio - 1))}>Ver {anio - 1}</Boton>
            <Boton disabled={anio === ULTIMO} onClick={() => poner('anio', String(anio + 1))}>Ver {anio + 1}</Boton>
          </div>
        </div>
        <ContenidoDePedido pedido={pedido} cargando="Cargando los meses…" vacio={() => null}>
          {({ meses }) => {
            const paraAbrir = meses.find((m) => m.puedeAbrirse);
            return (
              <>
                {paraAbrir && (
                  <Aviso tipo="atencion" accion={<Link to={`/cuotas/meses/${paraAbrir.periodo}`}>Revisar y abrir</Link>}>
                    <strong>{conMayuscula(nombreDelMes(paraAbrir.periodo))} todavía no está abierto.</strong> Las cuotas del mes se generan al abrirlo.
                  </Aviso>
                )}
                <Tabla titulo={`Estado de cada mes de ${anio}`} columnas={COLUMNAS} filas={meses} claveDe={(m) => m.periodo} />
              </>
            );
          }}
        </ContenidoDePedido>
      </section>
      <Monto />
    </>
  );
}
