import { useId, useState, type FormEvent } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { ES_DNI, formatearDni, leerDni } from '../../formato/numeros.ts';
import { CamposDeTutor, tutorEsValido, tutorParaEnviar, TUTOR_VACIO } from '../tutores/CamposDeTutor.tsx';

type Encontrado = Esquemas['IdentidadDeTutor']['tutor'];
export type TutorParaVincular = Esquemas['TutorDelAlumno'];

interface Props {
  /** Los DNI que ya están cargados, para no repetirlos. */
  yaCargados?: string[];
  alCancelar: () => void;
  /** Si falla, el diálogo queda abierto con el error y lo escrito. */
  alAgregar: (tutor: TutorParaVincular, persona: { nombre: string; apellido: string }) => Promise<void> | void;
}

/** Primero el DNI: si la persona ya existe en la plataforma se confirma quién es, y si no, se cargan sus datos (RN-29). */
export function AgregarTutor(props: Props) {
  const [busqueda, setBusqueda] = useState<{ dni: string; encontrado: Encontrado } | null>(null);
  if (!busqueda) return <BuscarPorDni yaCargados={props.yaCargados} alCancelar={props.alCancelar} alBuscar={(dni, encontrado) => setBusqueda({ dni, encontrado })} />;
  return <Vincular {...props} {...busqueda} alVolver={() => setBusqueda(null)} />;
}

function BuscarPorDni({ yaCargados = [], alCancelar, alBuscar }: { yaCargados?: string[]; alCancelar: () => void; alBuscar: (dni: string, encontrado: Encontrado) => void }) {
  const [escrito, setEscrito] = useState('');
  const [revisado, setRevisado] = useState(false);
  const { ocupado, error, enviar } = useEnvio();
  const dni = leerDni(escrito);
  const falla = !ES_DNI.test(dni) ? 'El DNI tiene 7 u 8 números.' : yaCargados.includes(dni) ? 'Ya agregaste a esta persona.' : null;

  function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (falla) return irAlPrimerError(evento.currentTarget);
    void enviar(async () => alBuscar(dni, (await datosDe(api.POST('/api/v1/tutores/busqueda-por-dni', { body: { dni } }))).tutor));
  }

  return (
    <form onSubmit={buscar} noValidate>
      <Campo etiqueta="DNI del tutor" ayuda="Vemos si ya está cargado, para no repetirlo." error={revisado ? falla : null}>
        {(c) => <input {...c} inputMode="numeric" autoComplete="off" maxLength={12} value={escrito} onChange={(e) => setEscrito(e.target.value)} />}
      </Campo>
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={alCancelar} disabled={ocupado}>Cancelar</Boton>
        <Boton variante="principal" type="submit" ocupado={ocupado} textoOcupado="Buscando…">Continuar</Boton>
      </div>
    </form>
  );
}

const PARENTESCOS = ['Madre', 'Padre', 'Abuela', 'Abuelo', 'Tía', 'Tío', 'Tutor legal'];

function Vincular({ alAgregar, alVolver, dni, encontrado }: Props & { alVolver: () => void; dni: string; encontrado: Encontrado }) {
  const idParentescos = useId();
  const [datos, setDatos] = useState(TUTOR_VACIO);
  const [parentesco, setParentesco] = useState('');
  const [revisado, setRevisado] = useState(false);
  const { ocupado, error, enviar } = useEnvio();

  function agregar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (parentesco.trim() === '' || (!encontrado && !tutorEsValido(datos))) return irAlPrimerError(evento.currentTarget);
    void enviar(async () => {
      const nuevos = encontrado ? null : tutorParaEnviar(datos);
      const { nombre, apellido } = encontrado ?? tutorParaEnviar(datos);
      await alAgregar({ dni, parentesco: parentesco.trim(), datos: nuevos }, { nombre, apellido });
    });
  }

  return (
    <form onSubmit={agregar} noValidate>
      {encontrado ? (
        <Aviso tipo="info">
          El DNI {formatearDni(dni)} es de <strong>{encontrado.nombre} {encontrado.apellido}</strong>
          {encontrado.enLaEscuela ? ', que ya es tutor de otro alumno.' : ', que ya tiene cuenta en SportGestor.'} Si es la persona que buscás, completá el parentesco.
        </Aviso>
      ) : (
        <>
          <p>No hay nadie con el DNI {formatearDni(dni)}. Completá sus datos.</p>
          <CamposDeTutor valor={datos} alCambiar={setDatos} revisado={revisado} />
        </>
      )}
      <Campo etiqueta="Parentesco" ayuda="Por ejemplo, madre o abuelo." error={revisado && parentesco.trim() === '' ? 'Escribí el parentesco.' : null}>
        {(c) => <input {...c} list={idParentescos} autoComplete="off" maxLength={30} value={parentesco} onChange={(e) => setParentesco(e.target.value)} />}
      </Campo>
      <datalist id={idParentescos}>
        {PARENTESCOS.map((uno) => <option key={uno} value={uno} />)}
      </datalist>
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={alVolver} disabled={ocupado}>Cambiar DNI</Boton>
        <Boton variante="principal" type="submit" ocupado={ocupado} textoOcupado="Guardando…">{encontrado ? 'Sí, agregar' : 'Agregar tutor'}</Boton>
      </div>
    </form>
  );
}
