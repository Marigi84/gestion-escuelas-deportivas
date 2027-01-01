import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso, Etiqueta } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha, formatearFechaHora, nombreDelMes } from '../../formato/fechas.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { formatearPorcentaje } from '../../formato/numeros.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { VolverAlListado } from '../VolverAlListado.tsx';
import { AjustarCuota } from './AjustarCuota.tsx';
import { EstadoDeCuota } from './estados.tsx';

type Cuota = Esquemas['Cuota'];
type Recargo = Cuota['recargos'][number];
type Accion = { tipo: 'ajustar' | 'anular' } | { tipo: 'condonar' | 'anular_recargo'; recargo: Recargo };

const ESTADO_DE_RECARGO = {
  vigente: <Etiqueta tipo="atencion">Vigente</Etiqueta>,
  condonado: <Etiqueta tipo="info">Condonado</Etiqueta>,
  anulado: <Etiqueta tipo="info">Anulado</Etiqueta>,
};
const quienYCuando = ({ por, en }: { por: string | null; en: string }) => [formatearFechaHora(en), por].filter(Boolean).join(', ');

/** P-10: una cuota con sus ajustes, recargos y pagos, y lo que se puede corregir (CU-12, #69, #70). */
export function DetalleDeCuota() {
  const { id = '' } = useParams();
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/cuotas/{id}', { params: { path: { id } } })), [id]));
  return (
    <>
      <VolverAlListado ruta="/cuotas">Volver a Cuotas</VolverAlListado>
      <ContenidoDePedido pedido={pedido} cargando="Cargando la cuota…" vacio={() => null}>
        {(cuota) => <Contenido key={cuota.id} inicial={cuota} alRecargar={pedido.reintentar} />}
      </ContenidoDePedido>
    </>
  );
}

function Contenido({ inicial, alRecargar }: { inicial: Cuota; alRecargar: () => void }) {
  const { sesion } = useSesion();
  const [cambio, setCambio] = useState<{ cuota: Cuota; aviso: string } | null>(null);
  const [accion, setAccion] = useState<Accion | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const cuota = cambio?.cuota ?? inicial;
  const { alumno } = cuota;
  const corregible = cuota.estado !== 'anulada' && !sesion?.modoSoporte;
  const cerrar = () => setAccion(null);

  // El botón que se tocó puede desaparecer: el foco pasa al título, y desde ahí se lee el resultado.
  useEffect(() => {
    if (cambio) titulo.current?.focus();
  }, [cambio]);

  return (
    <>
      <div className="ficha__estado">
        <h1 ref={titulo} tabIndex={-1}>Cuota de {nombreDelMes(cuota.periodo)}</h1>
        <EstadoDeCuota estado={cuota.estado} />
      </div>
      <p><Link to={`/alumnos/${alumno.id}`}>{alumno.nombre} {alumno.apellido}</Link></p>
      {cambio && <Aviso tipo="ok">{cambio.aviso}</Aviso>}
      <section className="panel" aria-label="Importes de la cuota">
        <dl className="datos">
          {cuota.descuento > 0 && <><dt>Monto del mes</dt><dd>{formatearPesos(cuota.monto)}, con el {formatearPorcentaje(cuota.descuento)} % de descuento por hermanos</dd></>}
          <dt>Cuota</dt>
          <dd>{formatearPesos(cuota.importe)}</dd>
          {Number(cuota.recargo) > 0 && <><dt>Recargo</dt><dd>{formatearPesos(cuota.recargo)}</dd></>}
          <dt>Pagado</dt>
          <dd>{formatearPesos(cuota.pagado)}</dd>
          <dt>Falta pagar</dt>
          <dd><strong>{formatearPesos(cuota.saldo)}</strong></dd>
          {!cuota.anulacion && <><dt>Vencimiento</dt><dd>{formatearFecha(cuota.fechaVencimiento)}</dd></>}
          {cuota.anulacion && <><dt>Anulada</dt><dd>{quienYCuando(cuota.anulacion)}: {cuota.anulacion.motivo}</dd></>}
        </dl>
        {corregible && (
          <div className="acciones">
            <Boton onClick={() => setAccion({ tipo: 'ajustar' })}>Ajustar el importe</Boton>
            <Boton onClick={() => setAccion({ tipo: 'anular' })}>Anular la cuota</Boton>
          </div>
        )}
      </section>

      {cuota.recargos.length > 0 && (
        <section className="panel" aria-labelledby="titulo-recargos">
          <h2 id="titulo-recargos">Recargos</h2>
          <Tabla
            titulo="Recargos de la cuota"
            filas={cuota.recargos}
            claveDe={(r) => r.id}
            columnas={[
              { titulo: 'Aplicado', celda: (r) => formatearFecha(r.fechaAplicacion) },
              { titulo: 'Porcentaje', celda: (r) => `${formatearPorcentaje(r.porcentaje)} %` },
              { titulo: 'Importe', numero: true, celda: (r) => formatearPesos(r.importe) },
              { titulo: 'Estado', celda: (r) => <>{ESTADO_DE_RECARGO[r.estado]}{r.cierre && <span className="tabla__nota">{quienYCuando(r.cierre)}: {r.cierre.motivo}</span>}</> },
              ...(corregible
                ? [{
                    titulo: 'Corregir',
                    celda: (r: Recargo) =>
                      r.estado === 'vigente' ? (
                        <span className="acciones acciones--juntas">
                          <Boton onClick={() => setAccion({ tipo: 'condonar', recargo: r })}>Condonar</Boton>
                          <Boton onClick={() => setAccion({ tipo: 'anular_recargo', recargo: r })}>Anular</Boton>
                        </span>
                      ) : '—',
                  }]
                : []),
            ]}
          />
        </section>
      )}

      {cuota.ajustes.length > 0 && (
        <section className="panel" aria-labelledby="titulo-ajustes">
          <h2 id="titulo-ajustes">Ajustes</h2>
          <Tabla
            titulo="Cambios del importe"
            filas={cuota.ajustes}
            claveDe={(a) => a.id}
            columnas={[
              { titulo: 'Cuándo y quién', celda: quienYCuando },
              { titulo: 'Antes', numero: true, celda: (a) => formatearPesos(a.importeAnterior) },
              { titulo: 'Después', numero: true, celda: (a) => formatearPesos(a.importeNuevo) },
              { titulo: 'Motivo', celda: (a) => a.motivo },
            ]}
          />
        </section>
      )}

      <section className="panel" aria-labelledby="titulo-pagos">
        <h2 id="titulo-pagos">Pagos</h2>
        {cuota.pagos.length === 0 ? (
          <p>Todavía no tiene pagos.</p>
        ) : (
          <Tabla
            titulo="Lo que se pagó de esta cuota"
            filas={cuota.pagos}
            claveDe={(p) => p.id}
            columnas={[
              { titulo: 'Fecha', celda: (p) => formatearFecha(p.fecha) },
              { titulo: 'Forma de pago', celda: (p) => p.formaDePago },
              { titulo: 'De', celda: (p) => (p.deRecargo ? 'Recargo' : 'Cuota') },
              { titulo: 'Importe', numero: true, celda: (p) => formatearPesos(p.importe) },
            ]}
          />
        )}
      </section>

      <AjustarCuota
        cuota={cuota}
        abierto={accion?.tipo === 'ajustar'}
        alCerrar={cerrar}
        alAjustar={(nueva) => setCambio({ cuota: nueva, aviso: `El importe de la cuota ahora es ${formatearPesos(nueva.importe)}.` })}
        alRecargar={alRecargar}
      />
      <DialogoDeConfirmacion
        abierto={accion?.tipo === 'anular'}
        titulo={`¿Anular la cuota de ${nombreDelMes(cuota.periodo)} de ${alumno.nombre} ${alumno.apellido}?`}
        confirmar="Anular la cuota"
        conMotivo
        alCerrar={cerrar}
        alDesactualizarse={alRecargar}
        alConfirmar={async (motivo) =>
          setCambio({ cuota: await datosDe(api.POST('/api/v1/cuotas/{id}/anulacion', { params: { path: { id: cuota.id } }, body: { motivo } })), aviso: 'La cuota quedó anulada.' })
        }
      >
        <p>Deja de deber {formatearPesos(cuota.saldo)}. La cuota queda en el historial, anulada.</p>
        {Number(cuota.pagado) > 0 && <p>Lo que ya pagó, {formatearPesos(cuota.pagado)}, pasa a otras cuotas que deba o queda a su favor.</p>}
      </DialogoDeConfirmacion>
      <CerrarRecargo
        accion={accion && 'recargo' in accion ? accion : null}
        alCerrar={cerrar}
        alRecargar={alRecargar}
        alGuardar={(nueva, aviso) => setCambio({ cuota: nueva, aviso })}
      />
    </>
  );
}

function CerrarRecargo({ accion, alCerrar, alRecargar, alGuardar }: { accion: { tipo: 'condonar' | 'anular_recargo'; recargo: Recargo } | null; alCerrar: () => void; alRecargar: () => void; alGuardar: (cuota: Cuota, aviso: string) => void }) {
  const condona = accion?.tipo === 'condonar';
  const importe = formatearPesos(accion?.recargo.importe ?? '0');
  const verbo = condona ? 'Condonar' : 'Anular';
  return (
    <DialogoDeConfirmacion
      abierto={accion !== null}
      titulo={`¿${verbo} el recargo de ${importe}?`}
      confirmar={`${verbo} el recargo`}
      conMotivo
      alCerrar={alCerrar}
      alDesactualizarse={alRecargar}
      alConfirmar={async (motivo) => {
        const pedido = { params: { path: { id: accion?.recargo.id ?? '' } }, body: { motivo } };
        const cuota = await datosDe(condona ? api.POST('/api/v1/recargos/{id}/condonacion', pedido) : api.POST('/api/v1/recargos/{id}/anulacion', pedido));
        alGuardar(cuota, `El recargo quedó ${condona ? 'condonado' : 'anulado'}.`);
      }}
    >
      <p>{condona ? 'Usalo cuando el recargo estaba bien, pero decidís no cobrarlo.' : 'Usalo cuando el recargo no correspondía.'} Deja de sumar a la deuda y no se vuelve a aplicar.</p>
      {Number(accion?.recargo.pagado ?? 0) > 0 && <p>Lo que ya pagó de este recargo pasa a otra deuda o queda a su favor.</p>}
    </DialogoDeConfirmacion>
  );
}
