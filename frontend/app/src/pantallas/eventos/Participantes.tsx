import { IconPlus } from '@tabler/icons-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { ErrorDeApi } from '../../api/errores.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso, Etiqueta } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { Dialogo } from '../../componentes/ui/Dialogo.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Paginador } from '../../componentes/ui/Paginador.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { useEnvio } from '../../componentes/useEnvio.ts';
import { useFiltros } from '../../componentes/useFiltros.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha, formatearFechaHora, hoyEnArgentina } from '../../formato/fechas.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { BuscarAlumno } from '../BuscarAlumno.tsx';
import { nombreCompleto } from '../etiquetas.ts';
import { comoCategoria, FiltroDeCategoria } from '../FiltroDeCategoria.tsx';

type Inscripcion = Esquemas['Inscripcion'];

/** Los anotados en un evento, con lo que pagó cada uno (CU-26, #78). */
export function Participantes({ evento, alCambiar }: { evento: Esquemas['Evento']; /** Cambiaron los anotados: hay que actualizar el evento. */ alCambiar: () => void }) {
  const { sesion } = useSesion();
  const { filtro, pagina, poner, irAPagina } = useFiltros();
  const categoria = comoCategoria(filtro('categoria'));
  const elegido = filtro('estado');
  const estado = elegido === 'anulada' || elegido === 'todos' ? elegido : 'vigente';
  const pedido = usePedido(
    useCallback(
      () =>
        datosDe(
          api.GET('/api/v1/eventos/{id}/inscripciones', {
            params: { path: { id: evento.id }, query: { pagina, ...(categoria && { categoria: Number(categoria) }), ...(estado !== 'todos' && { estado }) } },
          }),
        ),
      [evento.id, categoria, estado, pagina],
    ),
  );
  const [anotando, setAnotando] = useState(false);
  /** Mientras se guarda, Escape no cierra: no se perdería el resultado ni el error. */
  const [guardando, setGuardando] = useState(false);
  /** Se conserva al cerrar: así el diálogo devuelve el foco al botón. */
  const [aAnular, setAAnular] = useState<Inscripcion | null>(null);
  const [anulando, setAnulando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; alTitulo: boolean } | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const modifica = !sesion?.modoSoporte;
  const actualizar = () => {
    pedido.reintentar();
    alCambiar();
  };

  // La fila anulada puede desaparecer, y con ella su botón: el foco pasa al título.
  useEffect(() => {
    if (aviso?.alTitulo) titulo.current?.focus();
  }, [aviso]);

  return (
    <section className="panel" aria-labelledby="titulo-participantes">
      <div className="barra-de-listado">
        <h2 id="titulo-participantes" ref={titulo} tabIndex={-1}>Participantes</h2>
        {modifica && <Boton variante="principal" icono={<IconPlus aria-hidden="true" />} onClick={() => setAnotando(true)}>Anotar alumno</Boton>}
      </div>
      {aviso && <Aviso tipo="ok">{aviso.texto}</Aviso>}
      <div className="filtros">
        <FiltroDeCategoria valor={categoria} alElegir={(valor) => poner('categoria', valor)} />
        <Campo etiqueta="Estado">
          {(c) => (
            <select {...c} value={estado} onChange={(e) => poner('estado', e.target.value === 'vigente' ? '' : e.target.value)}>
              <option value="vigente">Anotados</option>
              <option value="anulada">Anuladas</option>
              <option value="todos">Todos</option>
            </select>
          )}
        </Campo>
      </div>
      <ContenidoDePedido
        pedido={pedido}
        cargando="Cargando los participantes…"
        vacio={({ total }) =>
          total === 0 &&
          (categoria || estado !== 'vigente' ? (
            <Vacio titulo="No encontramos participantes">Probá con otra categoría u otro estado.</Vacio>
          ) : (
            <Vacio titulo="Todavía no hay alumnos anotados">Anotalos a medida que las familias reserven.</Vacio>
          ))
        }
      >
        {(listado) => (
          <>
            <Tabla
              titulo={listado.total === 1 ? '1 participante' : `${listado.total} participantes`}
              filas={listado.datos}
              claveDe={(i) => i.id}
              columnas={[
                { titulo: 'Alumno', celda: (i) => <Link to={`/alumnos/${i.alumno.id}`}>{nombreCompleto(i.alumno)}</Link> },
                { titulo: 'Categoría', celda: (i) => i.categoria },
                { titulo: 'Anotado', celda: (i) => formatearFecha(hoyEnArgentina(new Date(i.inscriptaEn))) },
                { titulo: 'Precio', numero: true, celda: (i) => formatearPesos(i.precio) },
                { titulo: 'Pagado', numero: true, celda: (i) => (Number(i.pagado) > 0 ? formatearPesos(i.pagado) : '—') },
                { titulo: 'Falta pagar', numero: true, celda: (i) => formatearPesos(i.saldo) },
                {
                  titulo: 'Estado',
                  celda: (i) =>
                    i.anulacion ? (
                      <>
                        <Etiqueta tipo="error">Anulada</Etiqueta>
                        <span className="tabla__nota">{[formatearFechaHora(i.anulacion.en), i.anulacion.por].filter(Boolean).join(', ')}: {i.anulacion.motivo}</span>
                      </>
                    ) : Number(i.saldo) > 0 ? <Etiqueta tipo="info">Debe</Etiqueta> : <Etiqueta tipo="ok">Pagada</Etiqueta>,
                },
                ...(modifica
                  ? [{
                      titulo: 'Acciones',
                      celda: (i: Inscripcion) =>
                        i.estado === 'vigente' ? (
                          <Boton
                            aria-label={`Anular la inscripción de ${i.alumno.nombre} ${i.alumno.apellido}`}
                            onClick={() => {
                              setAAnular(i);
                              setAnulando(true);
                            }}
                          >
                            Anular
                          </Boton>
                        ) : '—',
                    }]
                  : []),
              ]}
            />
            <Paginador listado={listado} alCambiar={irAPagina} />
          </>
        )}
      </ContenidoDePedido>
      <Dialogo abierto={anotando} titulo="Anotar alumno" alCerrar={() => setAnotando(false)} ocupado={guardando}>
        <Anotar
          evento={evento}
          alCancelar={() => setAnotando(false)}
          alRepetido={actualizar}
          alOcupar={setGuardando}
          alAnotar={(nueva) => {
            setAviso({ texto: `${nueva.alumno.nombre} ${nueva.alumno.apellido} quedó en el evento, con un precio de ${formatearPesos(nueva.precio)}.`, alTitulo: false });
            setAnotando(false);
            actualizar();
          }}
        />
      </Dialogo>
      <DialogoDeConfirmacion
        abierto={anulando}
        titulo={`¿Anular la inscripción de ${aAnular?.alumno.nombre ?? ''} ${aAnular?.alumno.apellido ?? ''}?`}
        confirmar="Anular la inscripción"
        conMotivo
        alCerrar={() => setAnulando(false)}
        alDesactualizarse={actualizar}
        alConfirmar={async (motivo) => {
          if (!aAnular) return;
          await datosDe(api.POST('/api/v1/eventos/{id}/inscripciones/{inscripcionId}/anulacion', { params: { path: { id: evento.id, inscripcionId: aAnular.id } }, body: { motivo } }));
          setAviso({ texto: `La inscripción de ${aAnular.alumno.nombre} ${aAnular.alumno.apellido} quedó anulada.`, alTitulo: true });
          actualizar();
        }}
      >
        <p>Deja de deber {formatearPesos(aAnular?.saldo ?? '0')}. La inscripción queda en el historial y se lo puede anotar de nuevo.</p>
      </DialogoDeConfirmacion>
    </section>
  );
}

function Anotar({ evento, alAnotar, alRepetido, alOcupar, alCancelar }: { evento: Esquemas['Evento']; alAnotar: (inscripcion: Inscripcion) => void; alRepetido: () => void; alOcupar: (ocupado: boolean) => void; alCancelar: () => void }) {
  const { ocupado, error, enviar } = useEnvio();
  const anotar = (alumnoId: string) =>
    enviar(async () => {
      alOcupar(true);
      try {
        alAnotar(await datosDe(api.POST('/api/v1/eventos/{id}/inscripciones', { params: { path: { id: evento.id } }, body: { alumnoId } })));
      } catch (e) {
        // Otra persona lo anotó mientras tanto: la lista de atrás se actualiza.
        if (e instanceof ErrorDeApi && e.estado === 409) alRepetido();
        throw e;
      } finally {
        alOcupar(false);
      }
    });
  return (
    <>
      <p>Al elegirlo queda anotado y debe {formatearPesos(evento.precio)}.</p>
      <BuscarAlumno soloActivos ocupado={ocupado} alElegir={(a) => void anotar(a.id)} sinTexto={null} />
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={alCancelar} disabled={ocupado}>Cancelar</Boton>
      </div>
    </>
  );
}
