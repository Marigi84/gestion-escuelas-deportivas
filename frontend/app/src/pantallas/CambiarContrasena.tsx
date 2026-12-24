import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { AvisoDeError } from '../componentes/AvisoDeError.tsx';
import { AvisoSinCerrar } from '../componentes/AvisoSinCerrar.tsx';
import { CamposDeContrasenaNueva, errorDeLaNueva, errorDeLaRepetida } from '../componentes/CamposDeContrasenaNueva.tsx';
import { Aviso } from '../componentes/ui/Aviso.tsx';
import { Boton } from '../componentes/ui/Boton.tsx';
import { Campo } from '../componentes/ui/Campo.tsx';
import { ingresoDe, inicioDe } from '../rutas/zonas.ts';
import { cerrarSesion, type MotivoSinCerrar } from '../sesion/cierre.ts';
import { cambiarContrasena } from '../sesion/contrasena.ts';
import { useSesion } from '../sesion/contexto.ts';
import type { Sesion } from '../sesion/tipos.ts';
import { destinoGuardado } from './Ingreso.tsx';

/** P-22: cambiar la contraseña propia, por decisión de la persona o porque el sistema lo exige (RN-47). */
export function CambiarContrasena() {
  const { cargando, sesion } = useSesion();
  if (cargando) return <p className="cargando" role="status">Cargando…</p>;
  if (!sesion) return <Navigate to={ingresoDe('admin')} replace />;
  return <Formulario sesion={sesion} />;
}

function Formulario({ sesion }: { sesion: Sesion }) {
  const { recargar } = useSesion();
  const navegar = useNavigate();
  const { state } = useLocation();
  // Se fija al abrir: al guardar deja de ser obligatorio, pero la pantalla tiene que seguir su camino.
  const [obligatorio] = useState(sesion.debeCambiarContrasena);
  const [actual, setActual] = useState('');
  const [valor, setValor] = useState({ nueva: '', repetida: '' });
  const [revisado, setRevisado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [impedimento, setImpedimento] = useState<MotivoSinCerrar | null>(null);
  const [lista, setLista] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setRevisado(true);
    setError(null);
    if (actual === '' || (errorDeLaNueva(valor) ?? errorDeLaRepetida(valor))) return;
    setOcupado(true);
    try {
      await cambiarContrasena(actual, valor.nueva);
      await recargar();
      if (obligatorio) return void navegar(destinoGuardado(state) ?? inicioDe({ ...sesion, debeCambiarContrasena: false }), { replace: true });
      setLista(true);
    } catch (e) {
      setError(e);
    }
    setOcupado(false);
  }

  async function salir() {
    const resultado = await cerrarSesion(sesion.usuarioId, sesion.escuela?.codigo);
    if (!resultado.cerrada) return setImpedimento(resultado);
    await recargar();
  }

  return (
    <section className="panel ingreso">
      <h1>Cambiar contraseña</h1>
      <p className="pantalla__nota">{sesion.usuario}</p>
      {obligatorio && !lista && <Aviso tipo="info">Antes de seguir, elegí una contraseña que solo vos conozcas.</Aviso>}
      {impedimento && <AvisoSinCerrar accion="cerrar la sesión" resultado={impedimento} />}
      <AvisoDeError error={error} />
      {lista ? (
        <Aviso tipo="ok">Tu contraseña quedó cambiada. Si tenías la sesión abierta en otro dispositivo, se cerró.</Aviso>
      ) : (
        <form onSubmit={(e) => void enviar(e)} noValidate>
          <Campo etiqueta="Contraseña actual" error={revisado && actual === '' ? 'Escribí tu contraseña actual.' : null}>
            {(control) => (
              <input {...control} type="password" autoComplete="current-password" maxLength={200} value={actual} onChange={(e) => setActual(e.target.value)} />
            )}
          </Campo>
          <CamposDeContrasenaNueva valor={valor} alCambiar={setValor} revisado={revisado} />
          <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Guardando…">
            Guardar contraseña
          </Boton>
        </form>
      )}
      <div className="acciones">
        {obligatorio ? <Boton onClick={() => void salir()}>Cerrar sesión</Boton> : <Link className="boton" to={inicioDe(sesion)}>Volver</Link>}
      </div>
    </section>
  );
}
