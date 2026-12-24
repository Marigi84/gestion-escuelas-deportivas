import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { AvisoDeError } from '../componentes/AvisoDeError.tsx';
import { Aviso } from '../componentes/ui/Aviso.tsx';
import { Boton } from '../componentes/ui/Boton.tsx';
import { Campo } from '../componentes/ui/Campo.tsx';
import { pedirEnlace } from '../sesion/contrasena.ts';

/** P-31: pedir por mail el enlace para elegir otra contraseña (CU-29, RN-47). */
export function ContrasenaOlvidada() {
  const [mail, setMail] = useState('');
  const [revisado, setRevisado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pedido, setPedido] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setRevisado(true);
    setError(null);
    if (mail.trim() === '') return;
    setOcupado(true);
    try {
      await pedirEnlace(mail.trim());
      setPedido(true);
    } catch (e) {
      setError(e);
    }
    setOcupado(false);
  }

  return (
    <section className="panel ingreso">
      <p className="ingreso__marca">SportGestor</p>
      <h1>Contraseña olvidada</h1>
      {pedido ? (
        <Aviso tipo="ok">
          Si {mail.trim()} tiene una cuenta, le enviamos un enlace para elegir otra contraseña. Vence en 1 hora. Si no lo ves, revisá el correo no
          deseado.
        </Aviso>
      ) : (
        <>
          <p>Escribí el mail con el que ingresás. Te enviamos un enlace para elegir otra contraseña.</p>
          <AvisoDeError error={error} />
          <form onSubmit={(e) => void enviar(e)} noValidate>
            <Campo etiqueta="Mail" error={revisado && mail.trim() === '' ? 'Escribí tu mail.' : null}>
              {(control) => (
                <input {...control} type="email" autoComplete="username" autoCapitalize="none" maxLength={120} value={mail} onChange={(e) => setMail(e.target.value)} />
              )}
            </Campo>
            <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Enviando…">
              Enviar enlace
            </Boton>
          </form>
        </>
      )}
      <p>
        <Link to="/ingreso">Volver al ingreso</Link>
      </p>
    </section>
  );
}
