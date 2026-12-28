import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { ErrorDeApi } from '../../api/errores.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso, Etiqueta, type TipoAviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha, formatearFechaHora } from '../../formato/fechas.ts';
import { formatearDni } from '../../formato/numeros.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { CorregirPreinscripcion } from './CorregirPreinscripcion.tsx';
import { Duplicados } from './Duplicados.tsx';
import { useListado } from './Preinscripciones.tsx';

type Preinscripcion = Esquemas['Preinscripcion'];

const ESTADO: Record<Preinscripcion['estado'], { tipo: TipoAviso; texto: string }> = {
  pendiente: { tipo: 'atencion', texto: 'Pendiente' },
  aprobada: { tipo: 'ok', texto: 'Aprobada' },
  rechazada: { tipo: 'info', texto: 'Rechazada' },
};

interface AvisoDeCambio {
  tipo: 'ok' | 'atencion';
  texto: string;
}

const pedir = (id: string) => datosDe(api.GET('/api/v1/preinscripciones/{id}', { params: { path: { id } } }));

/** El panel con una preinscripción (P-03): sus datos, los duplicados, la corrección y la aprobación o el rechazo. */
export function DetalleDePreinscripcion() {
  const { id = '' } = useParams();
  const { search } = useLocation();
  const pedido = usePedido(useCallback(() => pedir(id), [id]));
  return (
    <section className="panel" aria-label="Preinscripción elegida">
      <p><Link to={{ pathname: '/preinscripciones', search }}>Volver al listado</Link></p>
      <ContenidoDePedido pedido={pedido} cargando="Cargando la preinscripción…" vacio={() => null}>
        {(preinscripcion) => <Contenido key={preinscripcion.id} inicial={preinscripcion} />}
      </ContenidoDePedido>
    </section>
  );
}

function Contenido({ inicial }: { inicial: Preinscripcion }) {
  const { sesion } = useSesion();
  const { actualizar } = useListado();
  const [preinscripcion, setPreinscripcion] = useState(inicial);
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [aviso, setAviso] = useState<AvisoDeCambio | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const { id, estado, alumno, alumnoId, resuelta, recibidaEn, datos } = preinscripcion;

  // Al resolverla desaparecen los botones: el foco pasa al título, para no perderlo.
  const resolvioAca = estado !== inicial.estado;
  useEffect(() => {
    if (resolvioAca) titulo.current?.focus();
  }, [resolvioAca]);

  function mostrar(nueva: Preinscripcion, texto: AvisoDeCambio | null) {
    setPreinscripcion(nueva);
    setCorrigiendo(false);
    setAviso(texto);
    actualizar();
  }

  return (
    <>
      <h2 ref={titulo} tabIndex={-1}>{alumno ? `${alumno.nombre} ${alumno.apellido}` : 'Datos borrados'}</h2>
      <p className="ficha__estado">
        <Etiqueta tipo={ESTADO[estado].tipo}>{ESTADO[estado].texto}</Etiqueta>
        <span>Recibida el {formatearFechaHora(recibidaEn)}</span>
      </p>
      {aviso && !corrigiendo && <Aviso tipo={aviso.tipo} accion={alumnoId && <Link to={`/alumnos/${alumnoId}`}>Ver la ficha del alumno</Link>}>{aviso.texto}</Aviso>}
      {resuelta && <p>La resolvió {resuelta.por} el {formatearFechaHora(resuelta.en)}.</p>}
      {alumnoId && !aviso && <p><Link to={`/alumnos/${alumnoId}`}>Ver la ficha del alumno</Link></p>}
      {estado === 'rechazada' && <p className="pantalla__nota">{datos ? 'Sus datos se borran solos a los 30 días del rechazo.' : 'Los datos personales se borraron a los 30 días del rechazo.'}</p>}
      {datos && corrigiendo && (
        <CorregirPreinscripcion id={id} datos={datos} alCancelar={() => setCorrigiendo(false)} alGuardar={(guardada) => mostrar(guardada, { tipo: 'ok', texto: 'Los datos quedaron corregidos.' })} />
      )}
      {datos && !corrigiendo && (estado === 'pendiente' ? (
        <Pendiente preinscripcion={preinscripcion} soloVer={sesion?.modoSoporte ?? false} alCorregir={() => setCorrigiendo(true)} alCambiar={mostrar}>
          <Datos datos={datos} />
        </Pendiente>
      ) : (
        <Datos datos={datos} />
      ))}
    </>
  );
}

interface PropsPendiente {
  preinscripcion: Preinscripcion;
  soloVer: boolean;
  alCorregir: () => void;
  alCambiar: (nueva: Preinscripcion, aviso: AvisoDeCambio | null) => void;
  children: ReactNode;
}

/** Los duplicados, que se vuelven a buscar con cada cambio, y qué hacer con ella (#64). */
function Pendiente({ preinscripcion, soloVer, alCorregir, alCambiar, children }: PropsPendiente) {
  const { id, alumno } = preinscripcion;
  const ruta = { params: { path: { id } } };
  const duplicados = usePedido(
    useCallback(() => datosDe(api.GET('/api/v1/preinscripciones/{id}/duplicados', { params: { path: { id: preinscripcion.id } } })), [preinscripcion]),
  );
  const [rechazando, setRechazando] = useState(false);
  const { ocupado, error, enviar } = useEnvio();

  async function resolver(accion: () => Promise<Preinscripcion>, texto: (resuelta: Preinscripcion) => string) {
    try {
      const resuelta = await accion();
      alCambiar(resuelta, { tipo: 'ok', texto: texto(resuelta) });
    } catch (e) {
      if (!(e instanceof ErrorDeApi && e.estado === 409)) throw e;
      // Cambió mientras se revisaba: se muestra cómo está ahora.
      const actual = await pedir(id);
      alCambiar(actual, actual.estado === 'pendiente' ? null : { tipo: 'atencion', texto: 'Otra persona la resolvió mientras la revisabas. Así quedó.' });
      if (actual.estado === 'pendiente') throw e;
    }
  }

  const aprobar = ({ alumno: encontrado, tutores }: Esquemas['Duplicados']) =>
    resolver(
      () => datosDe(api.POST('/api/v1/preinscripciones/{id}/aprobacion', { ...ruta, body: { reactivar: encontrado?.id ?? null, tutoresExistentes: tutores.map(({ dni }) => dni) } })),
      (aprobada) => `${aprobada.alumno?.nombre} ${encontrado ? 'volvió a la escuela, con su historial' : 'ya está en el listado de alumnos'}. Si tiene hermanos acá, agregalos en su ficha.`,
    );
  const rechazar = () => resolver(() => datosDe(api.POST('/api/v1/preinscripciones/{id}/rechazo', ruta)), () => 'La preinscripción quedó rechazada.');

  const encontrado = duplicados.estado === 'listo' ? duplicados.datos.alumno?.estado : undefined;
  return (
    <>
      {duplicados.estado === 'error' && <AvisoDeError error={duplicados.error} />}
      {duplicados.estado === 'listo' && <Duplicados duplicados={duplicados.datos} />}
      {children}
      <AvisoDeError error={error} />
      {!soloVer && (
        <div className="acciones">
          <Boton onClick={alCorregir} disabled={ocupado}>Corregir datos</Boton>
          <Boton onClick={() => setRechazando(true)} disabled={ocupado}>Rechazar</Boton>
          {encontrado !== 'activo' && (
            <Boton
              variante="principal"
              ocupado={ocupado}
              textoOcupado="Aprobando…"
              disabled={duplicados.estado !== 'listo'}
              onClick={() => duplicados.estado === 'listo' && void enviar(() => aprobar(duplicados.datos))}
            >
              {encontrado === 'baja' ? 'Aprobar y reactivar' : 'Aprobar'}
            </Boton>
          )}
        </div>
      )}
      <DialogoDeConfirmacion
        abierto={rechazando}
        titulo={`¿Rechazar la preinscripción de ${alumno?.nombre} ${alumno?.apellido}?`}
        confirmar="Rechazar"
        alCerrar={() => setRechazando(false)}
        alConfirmar={rechazar}
      >
        <p>No se crea ningún alumno y no se puede deshacer. Sus datos se borran a los 30 días. A la familia no se le avisa: si hace falta, escribile vos.</p>
      </DialogoDeConfirmacion>
    </>
  );
}

function Datos({ datos: { alumno, tutores, salud } }: { datos: NonNullable<Preinscripcion['datos']> }) {
  return (
    <>
      <h3>Alumno</h3>
      <dl className="datos">
        <dt>DNI</dt><dd>{formatearDni(alumno.dni)}</dd>
        <dt>Nacimiento</dt><dd>{formatearFecha(alumno.fechaNacimiento)}</dd>
        <dt>Domicilio</dt><dd>{alumno.domicilio}</dd>
        <dt>Asiste a</dt><dd>{alumno.escuelaAsiste ?? '—'}</dd>
      </dl>
      {tutores.map((tutor) => (
        <div key={tutor.dni}>
          <h3>{tutor.nombre} {tutor.apellido}, {tutor.parentesco.toLowerCase()}</h3>
          <dl className="datos">
            <dt>DNI</dt><dd>{formatearDni(tutor.dni)}</dd>
            <dt>Teléfono</dt><dd>{tutor.telefono}</dd>
            <dt>Mail</dt><dd>{tutor.mail ?? '—'}</dd>
            <dt>Emergencia</dt><dd>{tutor.telefonoEmergencia ?? '—'}</dd>
          </dl>
        </div>
      ))}
      {salud && (
        <>
          <h3>Salud</h3>
          <p className="pantalla__nota">Solo la ven los administradores de la escuela.</p>
          <dl className="datos">
            <dt>Alergias</dt><dd>{salud.alergias ?? '—'}</dd>
            <dt>Condiciones</dt><dd>{salud.condicionesMedicas ?? '—'}</dd>
          </dl>
        </>
      )}
    </>
  );
}
