import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, datosDe } from '../api/cliente.ts';
import { AvisoDeError } from '../componentes/AvisoDeError.tsx';
import { Aviso } from '../componentes/ui/Aviso.tsx';
import { Boton } from '../componentes/ui/Boton.tsx';
import { Campo } from '../componentes/ui/Campo.tsx';
import { ContenidoDePedido } from '../componentes/ui/Estados.tsx';
import { irAlPrimerError, useEnvio } from '../componentes/useEnvio.ts';
import { usePedido } from '../componentes/usePedido.ts';
import { CamposDePersona, faltaTexto, PERSONA_VACIA, personaEsValida, personaParaEnviar } from './CamposDePersona.tsx';

const CONTACTO = 'hola@sportgestor.com.ar';
const pedirEstado = () => datosDe(api.GET('/api/v1/publico/registro'));

/** P-33: una escuela se registra sola (CU-22, RN-41, #56). El mail se confirma al elegir la contraseña, en P-32. */
export function Registro() {
  const pedido = usePedido(pedirEstado);
  return (
    <section className="panel ingreso">
      <p className="ingreso__marca">SportGestor</p>
      <h1>Registrar una escuela</h1>
      <ContenidoDePedido pedido={pedido} cargando="Cargando…" vacio={() => null}>
        {({ abierto }) =>
          abierto ? (
            <Formulario />
          ) : (
            <Aviso tipo="info">
              <span>Por ahora el registro está cerrado: estamos sumando escuelas de a poco. Si querés usar SportGestor en la tuya, escribinos a <a href={`mailto:${CONTACTO}`}>{CONTACTO}</a>.</span>
            </Aviso>
          )
        }
      </ContenidoDePedido>
      <p><Link to="/ingreso">Ir al ingreso</Link></p>
    </section>
  );
}

function Formulario() {
  const [nombre, setNombre] = useState('');
  const [persona, setPersona] = useState(PERSONA_VACIA);
  const [revisado, setRevisado] = useState(false);
  const { ocupado, listo, error, enviar } = useEnvio();

  function registrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (faltaTexto(nombre) || !personaEsValida(persona)) return irAlPrimerError(evento.currentTarget);
    void enviar(() => datosDe(api.POST('/api/v1/publico/escuelas', { body: { nombre: nombre.trim(), administrador: personaParaEnviar(persona) } })));
  }

  // Dice lo mismo tenga o no cuenta ese mail: el resto lo explica el mensaje que le llega.
  if (listo) {
    return (
      <Aviso tipo="ok">
        Te enviamos un mail a {persona.mail.trim()} con el paso siguiente. Hasta confirmarlo no se puede ingresar. Si no lo ves, revisá el correo no
        deseado.
      </Aviso>
    );
  }
  return (
    <form onSubmit={registrar} noValidate>
      <Campo etiqueta="Nombre de la escuela" error={revisado ? faltaTexto(nombre) : null}>
        {(c) => <input {...c} autoComplete="organization" maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} />}
      </Campo>
      <h2>Tus datos</h2>
      <p className="pantalla__nota">Vas a ser quien administra la escuela. Después podés sumar a otras personas.</p>
      <CamposDePersona valor={persona} alCambiar={setPersona} revisado={revisado} propios />
      <AvisoDeError error={error} />
      <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Registrando…">Registrar escuela</Boton>
    </form>
  );
}
