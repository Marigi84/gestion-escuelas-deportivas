import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorDeApi } from '../api/errores.ts';
import { AvisoDeError } from '../componentes/AvisoDeError.tsx';
import { CamposDeContrasenaNueva, errorDeLaNueva, errorDeLaRepetida } from '../componentes/CamposDeContrasenaNueva.tsx';
import { Aviso } from '../componentes/ui/Aviso.tsx';
import { Boton } from '../componentes/ui/Boton.tsx';
import { usarEnlace } from '../sesion/contrasena.ts';
import { useSesion } from '../sesion/contexto.ts';

/** P-32: elegir la contraseña con el enlace del mail, por olvido o por una invitación (RN-38, RN-47). */
export function NuevaContrasena() {
  const { token = '' } = useParams();
  const { recargar } = useSesion();
  const [valor, setValor] = useState({ nueva: '', repetida: '' });
  const [revisado, setRevisado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [lista, setLista] = useState(false);
  const enlaceVencido = error instanceof ErrorDeApi && error.estado === 404;

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setRevisado(true);
    setError(null);
    if (errorDeLaNueva(valor) ?? errorDeLaRepetida(valor)) return;
    setOcupado(true);
    try {
      await usarEnlace(token, valor.nueva);
      // Si había una sesión abierta en este navegador, el servidor ya la cerró.
      await recargar();
      setLista(true);
    } catch (e) {
      setError(e);
    }
    setOcupado(false);
  }

  return (
    <section className="panel ingreso">
      <p className="ingreso__marca">SportGestor</p>
      <h1>Nueva contraseña</h1>
      <AvisoDeError error={error} />
      {lista && <Aviso tipo="ok">Listo, tu contraseña quedó guardada. Ya podés ingresar con ella.</Aviso>}
      {!lista && !enlaceVencido && (
        <form onSubmit={(e) => void enviar(e)} noValidate>
          <CamposDeContrasenaNueva valor={valor} alCambiar={setValor} revisado={revisado} />
          <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Guardando…">
            Guardar contraseña
          </Boton>
        </form>
      )}
      <p>{enlaceVencido ? <Link to="/contrasena-olvidada">Pedir otro enlace</Link> : <Link to="/ingreso">Ir al ingreso</Link>}</p>
    </section>
  );
}
