import { IconPlus } from '@tabler/icons-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Dialogo } from '../../componentes/ui/Dialogo.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { formatearDni } from '../../formato/numeros.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { VolverAlListado } from '../VolverAlListado.tsx';
import { AgregarHermano } from './AgregarHermano.tsx';
import { AgregarTutor, type TutorParaVincular } from './AgregarTutor.tsx';
import { ALUMNO_VACIO, alumnoEsValido, alumnoParaEnviar, CamposDeAlumno, type Alumno } from './CamposDeAlumno.tsx';
import { CamposDeSalud, ElegirApto, guardarSalud, SALUD_VACIA, subirApto, tieneDatosDeSalud, type Salud } from './CamposDeSalud.tsx';
import { SALUD_SIN_GUARDAR } from './SaludDelAlumno.tsx';

interface Persona {
  nombre: string;
  apellido: string;
}
type TutorElegido = Persona & { tutor: TutorParaVincular };
type Hermano = Persona & { id: string };

const PASOS = ['Datos', 'Tutores', 'Hermanos', 'Salud'];

/** P-05: el alta directa de un alumno, en pasos (CU-06, RN-28, #59). No se guarda nada hasta el final. */
export function AltaDeAlumno() {
  const { sesion } = useSesion();
  const navegar = useNavigate();
  const [paso, setPaso] = useState(0);
  const [datos, setDatos] = useState(ALUMNO_VACIO);
  const [tutores, setTutores] = useState<TutorElegido[]>([]);
  const [hermano, setHermano] = useState<Hermano | null>(null);
  const [salud, setSalud] = useState(SALUD_VACIA);
  const [apto, setApto] = useState<File | null>(null);
  const { ocupado, error, enviar } = useEnvio();
  if (sesion?.modoSoporte) return <Navigate to="/alumnos" replace />;

  const guardar = () =>
    void enviar(async () => {
      const { id } = await datosDe(
        api.POST('/api/v1/alumnos', { body: { ...alumnoParaEnviar(datos), tutores: tutores.map(({ tutor }) => tutor), hermanoId: hermano?.id ?? null } }),
      );
      // El alumno ya está creado: si falla su salud, se completa en la ficha en lugar de repetir el alta.
      try {
        if (tieneDatosDeSalud(salud)) await guardarSalud(id, salud);
        if (apto) await subirApto(id, apto);
      } catch {
        return navegar(`/alumnos/${id}/salud`, { replace: true, state: SALUD_SIN_GUARDAR });
      }
      await navegar(`/alumnos/${id}`, { replace: true });
    });

  return (
    <>
      <VolverAlListado ruta="/alumnos">Volver a Alumnos</VolverAlListado>
      <h1>Nuevo alumno</h1>
      <ol className="pasos">
        {PASOS.map((nombre, i) => <li key={nombre} aria-current={i === paso ? 'step' : undefined}>{i + 1}. {nombre}</li>)}
      </ol>
      {paso === 0 && <Datos valor={datos} alCambiar={setDatos} alSeguir={() => setPaso(1)} />}
      {paso === 1 && <Tutores tutores={tutores} alCambiar={setTutores} alVolver={() => setPaso(0)} alSeguir={() => setPaso(2)} />}
      {paso === 2 && (
        <Hermanos nombre={datos.nombre.trim()} apellido={datos.apellido.trim()} hermano={hermano} alCambiar={setHermano} alVolver={() => setPaso(1)} alSeguir={() => setPaso(3)} />
      )}
      {paso === 3 && (
        <DatosDeSalud salud={salud} alCambiar={setSalud} apto={apto} alElegirApto={setApto}>
          <AvisoDeError error={error} />
          <div className="acciones">
            <Boton onClick={() => setPaso(2)} disabled={ocupado}>Atrás</Boton>
            <Boton variante="principal" ocupado={ocupado} textoOcupado="Guardando…" onClick={guardar}>Dar de alta</Boton>
          </div>
        </DatosDeSalud>
      )}
    </>
  );
}

/** Cada paso empieza con el foco en su título, para que se note el cambio también con lector de pantalla. */
function Paso({ titulo, children }: { titulo: string; children: ReactNode }) {
  const encabezado = useRef<HTMLHeadingElement>(null);
  useEffect(() => encabezado.current?.focus(), []);
  return (
    <section className="panel" aria-labelledby="titulo-paso">
      <h2 id="titulo-paso" ref={encabezado} tabIndex={-1}>{titulo}</h2>
      {children}
    </section>
  );
}

function Datos({ valor, alCambiar, alSeguir }: { valor: Alumno; alCambiar: (valor: Alumno) => void; alSeguir: () => void }) {
  const [revisado, setRevisado] = useState(false);
  const [existente, setExistente] = useState<Esquemas['AlumnoEncontrado']['alumno']>(null);
  const { ocupado, error, enviar } = useEnvio();

  function seguir(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    setExistente(null);
    if (!alumnoEsValido(valor)) return irAlPrimerError(evento.currentTarget);
    void enviar(async () => {
      const { alumno } = await datosDe(api.POST('/api/v1/alumnos/busqueda-por-dni', { body: { dni: alumnoParaEnviar(valor).dni } }));
      if (alumno) setExistente(alumno);
      else alSeguir();
    });
  }

  return (
    <Paso titulo="Datos del alumno">
      <form onSubmit={seguir} noValidate>
        <CamposDeAlumno
          valor={valor}
          alCambiar={(nuevo) => {
            alCambiar(nuevo);
            if (nuevo.dni !== valor.dni) setExistente(null);
          }}
          revisado={revisado}
        />
        <AvisoDeError error={error} />
        {existente && (
          <Aviso tipo="atencion" accion={<Link to={`/alumnos/${existente.id}`}>{existente.estado === 'baja' ? 'Ver la ficha y reactivarlo' : 'Ver la ficha'}</Link>}>
            Ese DNI es de {existente.nombre} {existente.apellido}, que {existente.estado === 'baja' ? 'está dado de baja. No hace falta cargarlo de nuevo.' : 'ya es alumno de la escuela.'}
          </Aviso>
        )}
        <Boton variante="principal" type="submit" ocupado={ocupado} textoOcupado="Revisando…">Continuar</Boton>
      </form>
    </Paso>
  );
}

interface PropsTutores {
  tutores: TutorElegido[];
  alCambiar: (tutores: TutorElegido[]) => void;
  alVolver: () => void;
  alSeguir: () => void;
}

function Tutores({ tutores, alCambiar, alVolver, alSeguir }: PropsTutores) {
  const [agregando, setAgregando] = useState(false);
  const [falta, setFalta] = useState(false);
  return (
    <Paso titulo="Tutores">
      <p>Tiene que haber al menos uno.</p>
      {tutores.length > 0 && <ul className="resultados">
        {tutores.map(({ tutor, nombre, apellido }) => (
          <li key={tutor.dni}>
            <span>{nombre} {apellido}, {tutor.parentesco} (DNI {formatearDni(tutor.dni)})</span>
            <Boton aria-label={`Quitar a ${nombre} ${apellido}`} onClick={() => alCambiar(tutores.filter((t) => t.tutor.dni !== tutor.dni))}>Quitar</Boton>
          </li>
        ))}
      </ul>}
      <Boton icono={<IconPlus aria-hidden="true" />} onClick={() => setAgregando(true)}>Agregar tutor</Boton>
      {falta && tutores.length === 0 && <Aviso tipo="error">Agregá al menos un tutor para seguir.</Aviso>}
      <div className="acciones">
        <Boton onClick={alVolver}>Atrás</Boton>
        <Boton variante="principal" onClick={() => (tutores.length === 0 ? setFalta(true) : alSeguir())}>Continuar</Boton>
      </div>
      <Dialogo abierto={agregando} titulo="Agregar tutor" alCerrar={() => setAgregando(false)}>
        <AgregarTutor
          yaCargados={tutores.map(({ tutor }) => tutor.dni)}
          alCancelar={() => setAgregando(false)}
          alAgregar={(tutor, persona) => {
            alCambiar([...tutores, { tutor, ...persona }]);
            setAgregando(false);
          }}
        />
      </Dialogo>
    </Paso>
  );
}

interface PropsHermanos extends Persona {
  hermano: Hermano | null;
  alCambiar: (hermano: Hermano | null) => void;
  alVolver: () => void;
  alSeguir: () => void;
}

function Hermanos({ nombre, apellido, hermano, alCambiar, alVolver, alSeguir }: PropsHermanos) {
  const [eligiendo, setEligiendo] = useState(false);
  return (
    <Paso titulo="Hermanos en la escuela">
      <p>Si {nombre} tiene un hermano en la escuela, elegilo para que se aplique el descuento. Si no, seguí.</p>
      {hermano ? (
        <ul className="resultados">
          <li>
            <span>{hermano.nombre} {hermano.apellido}</span>
            <Boton aria-label={`Quitar a ${hermano.nombre} ${hermano.apellido}`} onClick={() => alCambiar(null)}>Quitar</Boton>
          </li>
        </ul>
      ) : (
        <Boton icono={<IconPlus aria-hidden="true" />} onClick={() => setEligiendo(true)}>Elegir hermano</Boton>
      )}
      <div className="acciones">
        <Boton onClick={alVolver}>Atrás</Boton>
        <Boton variante="principal" onClick={alSeguir}>Continuar</Boton>
      </div>
      <Dialogo abierto={eligiendo} titulo="Elegir hermano" alCerrar={() => setEligiendo(false)}>
        <AgregarHermano
          apellido={apellido}
          alCancelar={() => setEligiendo(false)}
          alElegir={(elegido) => {
            alCambiar(elegido);
            setEligiendo(false);
          }}
        />
      </Dialogo>
    </Paso>
  );
}

interface PropsDeSalud {
  salud: Salud;
  alCambiar: (salud: Salud) => void;
  apto: File | null;
  alElegirApto: (apto: File | null) => void;
  children: ReactNode;
}

function DatosDeSalud({ salud, alCambiar, apto, alElegirApto, children }: PropsDeSalud) {
  const [rechazo, setRechazo] = useState<string | null>(null);
  return (
    <Paso titulo="Datos de salud">
      <p>Es todo opcional y se puede completar después. Solo lo ven los administradores de la escuela.</p>
      <CamposDeSalud valor={salud} alCambiar={alCambiar} />
      <h3>Apto médico (opcional)</h3>
      {apto && (
        <ul className="resultados">
          <li>
            <span>{apto.name}</span>
            <Boton aria-label="Quitar el apto médico" onClick={() => alElegirApto(null)}>Quitar</Boton>
          </li>
        </ul>
      )}
      <ElegirApto alElegir={alElegirApto} alRechazar={setRechazo}>{apto ? 'Elegir otro' : 'Elegir archivo'}</ElegirApto>
      {rechazo && <Aviso tipo="error">{rechazo}</Aviso>}
      {children}
    </Paso>
  );
}
