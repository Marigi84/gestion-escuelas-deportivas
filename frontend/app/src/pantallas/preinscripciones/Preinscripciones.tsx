import { IconDownload } from '@tabler/icons-react';
import { useCallback, useMemo } from 'react';
import { Link, NavLink, Outlet, useMatch, useOutletContext } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Paginador } from '../../componentes/ui/Paginador.tsx';
import { useFiltros } from '../../componentes/useFiltros.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFechaHora } from '../../formato/fechas.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { ResultadoDeImportacion, useImportacion } from './importacion.tsx';

type Estado = Esquemas['Preinscripcion']['estado'];

const ESTADOS: { estado: Estado; texto: string; ninguna: string }[] = [
  { estado: 'pendiente', texto: 'Pendientes', ninguna: 'No hay preinscripciones para revisar' },
  { estado: 'aprobada', texto: 'Aprobadas', ninguna: 'Todavía no hay aprobadas' },
  { estado: 'rechazada', texto: 'Rechazadas', ninguna: 'No hay rechazadas' },
];

export const pedirPlanilla = () => datosDe(api.GET('/api/v1/preinscripciones/planilla'));

/** Lo que el detalle le pide al listado: que se vuelva a leer. */
interface ContextoDeListado {
  actualizar: () => void;
}
export const useListado = () => useOutletContext<ContextoDeListado>();

/** P-03: importar y revisar las preinscripciones (CU-05, #63). El detalle de cada una tiene su dirección. */
export function Preinscripciones() {
  const { sesion } = useSesion();
  const { filtro, pagina, irAPagina, paraVolver } = useFiltros();
  const { estado, ninguna } = ESTADOS.find((uno) => uno.estado === filtro('estado')) ?? ESTADOS[0]!;
  const abierta = useMatch('/preinscripciones/:id') !== null;
  const planilla = usePedido(pedirPlanilla);
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/preinscripciones', { params: { query: { estado, pagina } } })), [estado, pagina]));
  const { reintentar: actualizar } = pedido;
  const importacion = useImportacion(actualizar);
  const contexto = useMemo(() => ({ actualizar }), [actualizar]);

  const conectada = planilla.estado === 'listo' && planilla.datos.enlace !== null;
  const sinConectar = planilla.estado === 'listo' && planilla.datos.enlace === null;
  const pendientes = pedido.estado === 'listo' ? pedido.datos.pendientes : 0;

  return (
    <>
      <div className="barra-de-listado">
        <h1>Preinscripciones</h1>
        {!sesion?.modoSoporte && conectada && (
          <div className="acciones">
            <Link to="/preinscripciones/planilla" className="boton">Planilla del formulario</Link>
            <Boton variante="principal" icono={<IconDownload aria-hidden="true" />} ocupado={importacion.ocupado} textoOcupado="Importando…" onClick={importacion.importar}>
              Importar respuestas nuevas
            </Boton>
          </div>
        )}
      </div>
      {!sesion?.modoSoporte && sinConectar && (
        <Aviso tipo="info" accion={<Link to="/preinscripciones/planilla">Conectar la planilla</Link>}>
          Para recibir preinscripciones, conectá la planilla con las respuestas del formulario de Google. Se hace una sola vez.
        </Aviso>
      )}
      <AvisoDeError error={importacion.error} />
      {importacion.resultado && <ResultadoDeImportacion resultado={importacion.resultado} />}
      <nav className="pestanas" aria-label="Estado de las preinscripciones">
        {ESTADOS.map((uno) => (
          <Link key={uno.estado} to={{ pathname: '/preinscripciones', search: uno.estado === 'pendiente' ? '' : `estado=${uno.estado}` }} aria-current={uno.estado === estado ? 'page' : undefined}>
            {uno.texto}{uno.estado === 'pendiente' && pendientes > 0 && ` (${pendientes})`}
          </Link>
        ))}
      </nav>
      <div className={`lista-y-detalle ${abierta ? 'lista-y-detalle--abierto' : ''}`}>
        <section className="panel lista-y-detalle__lista" aria-label="Listado">
          <ContenidoDePedido
            pedido={pedido}
            cargando="Cargando preinscripciones…"
            vacio={({ total }) => total === 0 && <Vacio titulo={ninguna}>{estado === 'pendiente' ? 'Las respuestas del formulario aparecen acá al importarlas.' : 'Van a aparecer acá a medida que las resuelvas.'}</Vacio>}
          >
            {(listado) => (
              <>
                <ul className="tarjetas">
                  {listado.datos.map(({ id, alumno, recibidaEn, resuelta }) => (
                    <li key={id}>
                      <NavLink to={{ pathname: `/preinscripciones/${id}`, search: paraVolver.filtros }}>
                        <strong>{alumno ? `${alumno.nombre} ${alumno.apellido}` : 'Datos borrados'}</strong>
                        <span>{alumno && `Categoría ${alumno.categoria} · `}{resuelta ? `Resuelta el ${formatearFechaHora(resuelta.en)}` : `Recibida el ${formatearFechaHora(recibidaEn)}`}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
                <Paginador listado={listado} alCambiar={irAPagina} />
              </>
            )}
          </ContenidoDePedido>
        </section>
        {abierta && <Outlet context={contexto satisfies ContextoDeListado} />}
      </div>
    </>
  );
}
