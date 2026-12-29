import { useState, type FormEvent } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { ES_DNI, leerDni } from '../../formato/numeros.ts';
import { alumnoDe, alumnoEsValido, alumnoParaEnviar, CamposDeAlumno, type Alumno } from '../alumnos/CamposDeAlumno.tsx';
import { CamposDeSalud, saludDe, saludParaEnviar } from '../alumnos/CamposDeSalud.tsx';
import { CampoDeParentesco } from '../tutores/CampoDeParentesco.tsx';
import { CamposDeTutor, tutorDe, tutorEsValido, tutorParaEnviar, type Tutor } from '../tutores/CamposDeTutor.tsx';

type Preinscripcion = Esquemas['Preinscripcion'];

interface TutorEscrito {
  dni: string;
  parentesco: string;
  datos: Tutor;
}

function paraEnviar(alumno: Alumno) {
  const { dni, nombre, apellido, fechaNacimiento, domicilio, escuelaAsiste } = alumnoParaEnviar(alumno);
  return { dni, nombre, apellido, fechaNacimiento, domicilio, escuelaAsiste };
}

/** Corregir lo que cargó la familia antes de aprobarla (CU-05). */
export function CorregirPreinscripcion({ id, datos, alCancelar, alGuardar }: {
  id: string;
  datos: NonNullable<Preinscripcion['datos']>;
  alCancelar: () => void;
  alGuardar: (preinscripcion: Preinscripcion) => void;
}) {
  const [alumno, setAlumno] = useState(() => alumnoDe({ ...datos.alumno, observaciones: null }));
  const [tutores, setTutores] = useState<TutorEscrito[]>(() => datos.tutores.map((tutor) => ({ dni: tutor.dni, parentesco: tutor.parentesco, datos: tutorDe(tutor) })));
  const [salud, setSalud] = useState(() => saludDe(datos.salud ?? { alergias: null, condicionesMedicas: null }));
  const [revisado, setRevisado] = useState(false);
  const { ocupado, error, enviar } = useEnvio();

  const cambiarTutor = (i: number, cambios: Partial<TutorEscrito>) => setTutores(tutores.map((tutor, j) => (i === j ? { ...tutor, ...cambios } : tutor)));
  const errorDelDni = (i: number): string | null => {
    const dni = leerDni(tutores[i]?.dni ?? '');
    if (!ES_DNI.test(dni)) return 'El DNI tiene 7 u 8 números.';
    return tutores.some((otro, j) => j < i && leerDni(otro.dni) === dni) ? 'Es el mismo DNI que el del primer tutor.' : null;
  };
  const esValido = alumnoEsValido(alumno) && tutores.every((tutor, i) => !errorDelDni(i) && tutor.parentesco.trim() !== '' && tutorEsValido(tutor.datos));

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (!esValido) return irAlPrimerError(evento.currentTarget);
    void enviar(async () => {
      alGuardar(
        await datosDe(
          api.PUT('/api/v1/preinscripciones/{id}', {
            params: { path: { id } },
            body: {
              alumno: paraEnviar(alumno),
              salud: saludParaEnviar(salud),
              tutores: tutores.map((tutor) => ({ ...tutorParaEnviar(tutor.datos), dni: leerDni(tutor.dni), parentesco: tutor.parentesco.trim() })),
            },
          }),
        ),
      );
    });
  }

  return (
    <form onSubmit={guardar} noValidate>
      <fieldset className="grupo-de-campos">
        <legend>Alumno</legend>
        <CamposDeAlumno valor={alumno} alCambiar={setAlumno} revisado={revisado} sinObservaciones />
      </fieldset>
      {tutores.map((tutor, i) => (
        <fieldset key={i} className="grupo-de-campos">
          <legend>{tutores.length === 1 ? 'Tutor' : `Tutor ${i + 1}`}</legend>
          <Campo etiqueta="DNI" error={revisado ? errorDelDni(i) : null}>
            {(c) => <input {...c} inputMode="numeric" autoComplete="off" maxLength={12} value={tutor.dni} onChange={(e) => cambiarTutor(i, { dni: e.target.value })} />}
          </Campo>
          <CampoDeParentesco valor={tutor.parentesco} alCambiar={(parentesco) => cambiarTutor(i, { parentesco })} revisado={revisado} />
          <CamposDeTutor valor={tutor.datos} alCambiar={(nuevos) => cambiarTutor(i, { datos: nuevos })} revisado={revisado} />
          {tutores.length > 1 && <Boton onClick={() => setTutores(tutores.filter((_, j) => j !== i))}>Quitar este tutor</Boton>}
        </fieldset>
      ))}
      <fieldset className="grupo-de-campos">
        <legend>Salud</legend>
        <CamposDeSalud valor={salud} alCambiar={setSalud} />
      </fieldset>
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={alCancelar} disabled={ocupado}>Cancelar</Boton>
        <Boton variante="principal" type="submit" ocupado={ocupado} textoOcupado="Guardando…">Guardar correcciones</Boton>
      </div>
    </form>
  );
}
