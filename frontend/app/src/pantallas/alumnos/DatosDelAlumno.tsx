import { useState, type FormEvent } from 'react';
import { api, datosDe } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { formatearFecha } from '../../formato/fechas.ts';
import { formatearDni } from '../../formato/numeros.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { alumnoDe, alumnoEsValido, alumnoParaEnviar, CamposDeAlumno } from './CamposDeAlumno.tsx';
import { useFicha } from './ficha.ts';

/** Pestaña Datos de la ficha: ver y modificar (#60). */
export function DatosDelAlumno() {
  const { ficha } = useFicha();
  const { sesion } = useSesion();
  const [modificando, setModificando] = useState(false);
  const [guardado, setGuardado] = useState(false);

  return (
    <section className="panel" aria-labelledby="titulo-datos">
      <h2 id="titulo-datos">Datos</h2>
      {modificando ? (
        <Modificar
          alTerminar={(cambio) => {
            setGuardado(cambio);
            setModificando(false);
          }}
        />
      ) : (
        <>
          {guardado && <Aviso tipo="ok">Los datos quedaron guardados.</Aviso>}
          <dl className="datos">
            <dt>DNI</dt>
            <dd>{formatearDni(ficha.dni)}</dd>
            <dt>Fecha de nacimiento</dt>
            <dd>{formatearFecha(ficha.fechaNacimiento)}</dd>
            <dt>Domicilio</dt>
            <dd>{ficha.domicilio}</dd>
            <dt>Escuela a la que asiste</dt>
            <dd>{ficha.escuelaAsiste ?? '—'}</dd>
            <dt>Observaciones</dt>
            <dd>{ficha.observaciones ?? '—'}</dd>
          </dl>
          {!sesion?.modoSoporte && <Boton onClick={() => setModificando(true)}>Modificar datos</Boton>}
        </>
      )}
    </section>
  );
}

function Modificar({ alTerminar }: { alTerminar: (guardado: boolean) => void }) {
  const { ficha, alCambiar } = useFicha();
  const [valor, setValor] = useState(() => alumnoDe(ficha));
  const [revisado, setRevisado] = useState(false);
  const { ocupado, error, enviar } = useEnvio();

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (!alumnoEsValido(valor)) return irAlPrimerError(evento.currentTarget);
    void enviar(async () => {
      alCambiar(await datosDe(api.PUT('/api/v1/alumnos/{id}', { params: { path: { id: ficha.id } }, body: alumnoParaEnviar(valor) })));
      alTerminar(true);
    });
  }

  return (
    <form onSubmit={guardar} noValidate>
      <CamposDeAlumno valor={valor} alCambiar={setValor} revisado={revisado} />
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={() => alTerminar(false)} disabled={ocupado}>Cancelar</Boton>
        <Boton variante="principal" type="submit" ocupado={ocupado} textoOcupado="Guardando…">Guardar datos</Boton>
      </div>
    </form>
  );
}
