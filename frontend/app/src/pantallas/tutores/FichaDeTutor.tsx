import { useCallback, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { SoloLecturaEnSoporte } from '../../componentes/SoloLectura.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearDni } from '../../formato/numeros.ts';
import { EstadoDeAlumno } from '../alumnos/Alumnos.tsx';
import { nombreCompleto } from '../etiquetas.ts';
import { VolverAlListado } from '../VolverAlListado.tsx';
import { CamposDeTutor, tutorDe, tutorEsValido, tutorParaEnviar } from './CamposDeTutor.tsx';

type Ficha = Esquemas['FichaDeTutor'];

/** La ficha de un tutor (P-07): sus alumnos en la escuela y sus datos. */
export function FichaDeTutor() {
  const { id = '' } = useParams();
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/tutores/{id}', { params: { path: { id } } })), [id]));
  return (
    <>
      <VolverAlListado ruta="/tutores">Volver a Tutores</VolverAlListado>
      <ContenidoDePedido pedido={pedido} cargando="Cargando el tutor…" vacio={() => null}>
        {(ficha) => <Contenido key={ficha.id} inicial={ficha} />}
      </ContenidoDePedido>
    </>
  );
}

function Contenido({ inicial }: { inicial: Ficha }) {
  const [ficha, setFicha] = useState(inicial);
  return (
    <>
      <section className="panel">
        <h1>{ficha.nombre} {ficha.apellido}</h1>
        <p>DNI {formatearDni(ficha.dni)}</p>
        <Tabla
          titulo={ficha.alumnos.length === 1 ? '1 alumno en la escuela' : `${ficha.alumnos.length} alumnos en la escuela`}
          filas={ficha.alumnos}
          claveDe={(a) => a.id}
          columnas={[
            { titulo: 'Alumno', celda: (a) => <Link to={`/alumnos/${a.id}/familia`}>{nombreCompleto(a)}</Link> },
            { titulo: 'Parentesco', celda: (a) => a.parentesco },
            { titulo: 'Estado', celda: (a) => <EstadoDeAlumno estado={a.estado} /> },
          ]}
        />
      </section>
      <section className="panel" aria-labelledby="titulo-datos">
        <h2 id="titulo-datos">Datos</h2>
        <SoloLecturaEnSoporte etiqueta="Datos">
          <Datos ficha={ficha} alGuardar={setFicha} />
        </SoloLecturaEnSoporte>
      </section>
    </>
  );
}

function Datos({ ficha, alGuardar }: { ficha: Ficha; alGuardar: (ficha: Ficha) => void }) {
  const [valor, setValor] = useState(() => tutorDe(ficha));
  const [revisado, setRevisado] = useState(false);
  const { ocupado, listo, error, enviar } = useEnvio();

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (!tutorEsValido(valor)) return irAlPrimerError(evento.currentTarget);
    void enviar(async () => alGuardar(await datosDe(api.PUT('/api/v1/tutores/{id}', { params: { path: { id: ficha.id } }, body: tutorParaEnviar(valor) }))));
  }

  return (
    <form onSubmit={guardar} noValidate>
      <p className="pantalla__nota">Son los datos de la persona: si también usa SportGestor en otra escuela, cambian para las dos. El DNI no se modifica, porque es su usuario del portal.</p>
      <CamposDeTutor valor={valor} alCambiar={setValor} revisado={revisado} />
      <AvisoDeError error={error} />
      {listo && <Aviso tipo="ok">Los datos quedaron guardados.</Aviso>}
      <Boton variante="principal" type="submit" ocupado={ocupado} textoOcupado="Guardando…">Guardar datos</Boton>
    </form>
  );
}
