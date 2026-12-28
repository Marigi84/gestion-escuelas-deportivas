import { useCallback, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso, Etiqueta, type TipoAviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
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

/** El panel con una preinscripción (P-03): sus datos, los duplicados y la corrección. */
export function DetalleDePreinscripcion() {
  const { id = '' } = useParams();
  const { search } = useLocation();
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/preinscripciones/{id}', { params: { path: { id } } })), [id]));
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
  const [corregida, setCorregida] = useState(false);
  const { id, estado, alumno, alumnoId, resuelta, recibidaEn, datos } = preinscripcion;
  const pendiente = estado === 'pendiente';

  return (
    <>
      <h2>{alumno ? `${alumno.nombre} ${alumno.apellido}` : 'Datos borrados'}</h2>
      <p className="ficha__estado">
        <Etiqueta tipo={ESTADO[estado].tipo}>{ESTADO[estado].texto}</Etiqueta>
        <span>Recibida el {formatearFechaHora(recibidaEn)}</span>
      </p>
      {resuelta && <p>La resolvió {resuelta.por} el {formatearFechaHora(resuelta.en)}.</p>}
      {alumnoId && <p><Link to={`/alumnos/${alumnoId}`}>Ver la ficha del alumno</Link></p>}
      {estado === 'rechazada' && <p className="pantalla__nota">{datos ? 'Sus datos se borran solos a los 30 días del rechazo.' : 'Los datos personales se borraron a los 30 días del rechazo.'}</p>}
      {datos && corrigiendo && (
        <CorregirPreinscripcion
          id={id}
          datos={datos}
          alCancelar={() => setCorrigiendo(false)}
          alGuardar={(guardada) => {
            setPreinscripcion(guardada);
            setCorrigiendo(false);
            setCorregida(true);
            actualizar();
          }}
        />
      )}
      {datos && !corrigiendo && (
        <>
          {corregida && <Aviso tipo="ok">Los datos quedaron corregidos.</Aviso>}
          {pendiente && <Duplicados preinscripcion={preinscripcion} />}
          <Datos datos={datos} />
          {pendiente && !sesion?.modoSoporte && <Boton onClick={() => setCorrigiendo(true)}>Corregir datos</Boton>}
        </>
      )}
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
